import crypto from 'crypto';
import { getSupabase } from '../db/supabase';

// Admin recovery codes: 10 one-time backup codes per account, for signing in when the
// authenticator phone is lost. Only a SHA-256 of each code is stored; codes are shown once.
const COUNT = 10;
// No 0/O, 1/I/L, so codes are easy to read and type
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const normalise = (code: string) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const hash = (code: string) => crypto.createHash('sha256').update(normalise(code)).digest('hex');

function newCode(): string {
  const bytes = crypto.randomBytes(8);
  let s = '';
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return `${s.slice(0, 4)}-${s.slice(4, 8)}`;
}

/** Looks like a recovery code rather than a 6-digit authenticator code */
export const isRecoveryCodeFormat = (input: string) => normalise(input).length === 8 && !/^\d+$/.test(normalise(input));

/** Replaces any existing codes for this account and returns the new ones (show them once). */
export async function generateRecoveryCodes(adminId: string): Promise<string[]> {
  const sb = getSupabase();
  const codes = Array.from({ length: COUNT }, newCode);
  const del = await sb.from('admin_recovery_codes').delete().eq('admin_id', adminId);
  if (del.error) throw new Error(del.error.message);
  const ins = await sb.from('admin_recovery_codes').insert(codes.map((c) => ({ admin_id: adminId, code_hash: hash(c) })));
  if (ins.error) throw new Error(ins.error.message);
  return codes;
}

/** Uses up one recovery code if it matches an unused one; true on success. */
export async function useRecoveryCode(adminId: string, input: string): Promise<boolean> {
  if (!isRecoveryCodeFormat(input)) return false;
  const { data, error } = await getSupabase()
    .from('admin_recovery_codes')
    .update({ used_at: new Date().toISOString() })
    .eq('admin_id', adminId)
    .eq('code_hash', hash(input))
    .is('used_at', null)
    .select('id');
  if (error) return false;
  return (data || []).length > 0;
}

/** Unused codes left per account */
export async function remainingRecoveryCodes(adminIds: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  if (!adminIds.length) return out;
  const { data } = await getSupabase().from('admin_recovery_codes').select('admin_id').in('admin_id', adminIds).is('used_at', null);
  for (const r of data || []) out[r.admin_id] = (out[r.admin_id] || 0) + 1;
  return out;
}

export async function deleteRecoveryCodes(adminId: string): Promise<void> {
  await getSupabase().from('admin_recovery_codes').delete().eq('admin_id', adminId);
}
