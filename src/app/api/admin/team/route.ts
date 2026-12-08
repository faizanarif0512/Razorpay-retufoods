import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, revokeAllSessions } from '@/lib/auth/adminAccess';
import { getSupabase } from '@/lib/db/supabase';
import { hashPassword } from '@/lib/db/password';
import { listAuthenticators, createAuthenticatorInvite, removeAuthenticator, removeAllAuthenticators } from '@/lib/auth/authenticators';

// Owner only: manage admin accounts. Passwords are typed by the owner and stored hashed only.
const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });

async function list() {
  const sb = getSupabase();
  const [{ data: admins }, { data: sessions }] = await Promise.all([
    sb.from('admin_users').select('id, email, name, role, is_active, totp_enabled, last_login_at, created_at').order('created_at'),
    sb.from('admin_sessions').select('admin_id, last_seen_at, expires_at').is('revoked_at', null).gt('expires_at', new Date().toISOString()),
  ]);
  const live = new Map<string, number>();
  for (const s of sessions || []) live.set(s.admin_id, (live.get(s.admin_id) || 0) + 1);
  const auths = await listAuthenticators((admins || []).map((a: any) => a.id));
  return (admins || []).map((a: any) => ({ ...a, active_sessions: live.get(a.id) || 0, authenticators: auths.filter((x) => x.admin_id === a.id) }));
}

export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req, 'team');
  if (ctx instanceof NextResponse) return ctx;
  return NextResponse.json({ success: true, admins: await list(), you: ctx.adminId });
}

// POST { email, name, role, password } → create
export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req, 'team');
  if (ctx instanceof NextResponse) return ctx;
  const b = await req.json().catch(() => ({}));
  const email = String(b.email || '').trim().toLowerCase();
  const name = String(b.name || '').trim().slice(0, 80);
  const role = b.role === 'owner' ? 'owner' : 'ops';
  const password = String(b.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Enter a valid email address');
  if (name.length < 2) return fail('Enter a name');
  if (password.length < 12) return fail('Use a password of at least 12 characters');
  const { data: exists } = await getSupabase().from('admin_users').select('id').eq('email', email).maybeSingle();
  if (exists) return fail('An admin with this email already exists');
  const { hash, salt } = hashPassword(password);
  const { error } = await getSupabase().from('admin_users').insert({
    id: `adm_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    email,
    name,
    role,
    password_hash: hash,
    password_salt: salt,
    is_active: true,
  });
  if (error) return fail('Could not create the account', 500);
  return NextResponse.json({ success: true, admins: await list() });
}

// PATCH { id, action: 'deactivate' | 'activate' | 'reset_2fa' | 'signout' | 'role' | 'password', role?, password? }
export async function PATCH(req: NextRequest) {
  const ctx = await requireAdmin(req, 'team');
  if (ctx instanceof NextResponse) return ctx;
  const b = await req.json().catch(() => ({}));
  const id = String(b.id || '');
  const sb = getSupabase();
  const { data: target } = await sb.from('admin_users').select('id, role, is_active').eq('id', id).maybeSingle();
  if (!target) return fail('Admin not found', 404);
  const self = id === ctx.adminId;
  // Actions on your own account sign out your other devices but keep this one
  const keep = self ? ctx.sid : undefined;

  // The master account can't lock itself out
  if (self && ['deactivate', 'role'].includes(b.action)) return fail('You can’t remove your own owner access.');
  if (target.role === 'owner' && !self && ['deactivate', 'role'].includes(b.action)) {
    const { count } = await sb.from('admin_users').select('id', { count: 'exact', head: true }).eq('role', 'owner').eq('is_active', true);
    if ((count || 0) <= 1) return fail('There must always be one active owner.');
  }

  switch (b.action) {
    case 'deactivate':
      await sb.from('admin_users').update({ is_active: false }).eq('id', id);
      await revokeAllSessions(id);
      break;
    case 'activate':
      await sb.from('admin_users').update({ is_active: true }).eq('id', id);
      break;
    case 'reset_2fa':
      await removeAllAuthenticators(id);
      await sb.from('admin_users').update({ totp_enabled: false, totp_secret: null, totp_last_step: null }).eq('id', id);
      await revokeAllSessions(id, keep);
      break;
    case 'signout':
      await revokeAllSessions(id, keep);
      break;
    case 'role':
      await sb.from('admin_users').update({ role: b.role === 'owner' ? 'owner' : 'ops' }).eq('id', id);
      await revokeAllSessions(id);
      break;
    case 'password': {
      const pw = String(b.password || '');
      if (pw.length < 12) return fail('Use a password of at least 12 characters');
      const { hash, salt } = hashPassword(pw);
      await sb.from('admin_users').update({ password_hash: hash, password_salt: salt }).eq('id', id);
      await revokeAllSessions(id, keep);
      break;
    }
    case 'add_authenticator': {
      // One-time setup link (24 h) for another person or device; existing authenticators stay valid
      const label = String(b.label || '').trim() || 'New authenticator';
      const { token, expiresAt } = await createAuthenticatorInvite(id, label, ctx.adminId);
      const origin = (process.env.NEXT_PUBLIC_STORE_URL || new URL(req.url).origin).replace(/\/$/, '');
      return NextResponse.json({ success: true, admins: await list(), link: `${origin}/admin/setup-authenticator?token=${token}`, expiresAt });
    }
    case 'remove_authenticator': {
      const auths = await listAuthenticators([id]);
      if (!auths.some((x) => x.id === b.authId)) return fail('Authenticator not found', 404);
      // Removing the last one would show a fresh setup key to whoever signs in next
      if (auths.length <= 1) return fail('This is the account’s only authenticator. Add another one first, or use Reset two-step.');
      await removeAuthenticator(id, String(b.authId));
      break;
    }
    default:
      return fail('Unknown action');
  }
  return NextResponse.json({ success: true, admins: await list() });
}
