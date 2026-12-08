import crypto from 'crypto';
import { getSupabase } from '../db/supabase';
import { newTotpSecret, verifyTotp, otpauthUrl } from './totp';

// Several authenticator apps per admin account. Any one of them can sign in; removing one
// never affects the others. New ones are added through one-time setup links the owner sends.
const INVITE_TTL_MS = 24 * 60 * 60 * 1000;
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const newId = (p: string) => `${p}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

export interface AuthenticatorRow {
  id: string;
  admin_id: string;
  label: string;
  last_used_at: string | null;
  created_at: string;
}

export async function listAuthenticators(adminIds: string[]): Promise<AuthenticatorRow[]> {
  if (!adminIds.length) return [];
  const { data, error } = await getSupabase()
    .from('admin_authenticators')
    .select('id, admin_id, label, last_used_at, created_at')
    .in('admin_id', adminIds)
    .order('created_at');
  if (error) throw new Error(error.message);
  return (data || []) as AuthenticatorRow[];
}

export async function hasAuthenticator(adminId: string): Promise<boolean> {
  const { count } = await getSupabase().from('admin_authenticators').select('id', { count: 'exact', head: true }).eq('admin_id', adminId);
  return (count || 0) > 0;
}

/** True if the code matches any of the account's authenticators (each code works once per device) */
export async function verifyAnyAuthenticator(adminId: string, code: string): Promise<boolean> {
  const sb = getSupabase();
  const { data } = await sb.from('admin_authenticators').select('id, secret, last_used_step').eq('admin_id', adminId);
  for (const a of data || []) {
    const step = verifyTotp(a.secret, code);
    if (step === null || (a.last_used_step && step <= Number(a.last_used_step))) continue;
    await sb.from('admin_authenticators').update({ last_used_step: step, last_used_at: new Date().toISOString() }).eq('id', a.id);
    return true;
  }
  return false;
}

export async function addAuthenticator(adminId: string, label: string, secret: string, createdBy: string, step?: number): Promise<void> {
  const { error } = await getSupabase().from('admin_authenticators').insert({
    id: newId('auth'),
    admin_id: adminId,
    label: label.slice(0, 60),
    secret,
    last_used_step: step ?? null,
    last_used_at: step ? new Date().toISOString() : null,
    created_by: createdBy,
  });
  if (error) throw new Error(error.message);
}

export async function removeAuthenticator(adminId: string, authId: string): Promise<void> {
  await getSupabase().from('admin_authenticators').delete().eq('id', authId).eq('admin_id', adminId);
}

export async function removeAllAuthenticators(adminId: string): Promise<void> {
  const sb = getSupabase();
  await sb.from('admin_authenticators').delete().eq('admin_id', adminId);
  await sb.from('admin_authenticator_invites').delete().eq('admin_id', adminId).is('used_at', null);
}

/** Owner creates a one-time setup link for a new authenticator on an account */
export async function createAuthenticatorInvite(adminId: string, label: string, createdBy: string): Promise<{ token: string; expiresAt: string }> {
  const token = crypto.randomBytes(24).toString('base64url');
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS).toISOString();
  const { error } = await getSupabase().from('admin_authenticator_invites').insert({
    token_hash: sha(token),
    admin_id: adminId,
    label: label.slice(0, 60) || 'New authenticator',
    secret: newTotpSecret(),
    expires_at: expiresAt,
    created_by: createdBy,
  });
  if (error) throw new Error(error.message);
  return { token, expiresAt };
}

async function openInvite(token: string) {
  const { data } = await getSupabase()
    .from('admin_authenticator_invites')
    .select('token_hash, admin_id, label, secret, expires_at, used_at, created_by, admin:admin_users(email, is_active)')
    .eq('token_hash', sha(String(token || '')))
    .maybeSingle();
  const admin: any = (data as any)?.admin;
  if (!data || data.used_at || new Date(data.expires_at).getTime() < Date.now() || !admin?.is_active) return null;
  return { ...data, email: admin.email as string };
}

/** What the setup page shows: the key to add to the app */
export async function describeInvite(token: string) {
  const inv = await openInvite(token);
  if (!inv) return null;
  return { email: inv.email, label: inv.label, secret: inv.secret, otpauthUrl: otpauthUrl(inv.secret, inv.email), expiresAt: inv.expires_at };
}

/** The person proves the app works by entering one code; the authenticator is then linked */
export async function confirmInvite(token: string, code: string): Promise<{ ok: boolean; email?: string }> {
  const inv = await openInvite(token);
  if (!inv) return { ok: false };
  const step = verifyTotp(inv.secret, code);
  if (step === null) return { ok: false, email: inv.email };
  const sb = getSupabase();
  // Single use: only the first confirmation wins
  const { data: claimed } = await sb
    .from('admin_authenticator_invites')
    .update({ used_at: new Date().toISOString() })
    .eq('token_hash', inv.token_hash)
    .is('used_at', null)
    .select('token_hash');
  if (!claimed?.length) return { ok: false };
  await addAuthenticator(inv.admin_id, inv.label, inv.secret, `invite:${inv.created_by || ''}`, step);
  await sb.from('admin_users').update({ totp_enabled: true }).eq('id', inv.admin_id);
  return { ok: true, email: inv.email };
}
