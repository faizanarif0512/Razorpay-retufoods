import crypto from 'crypto';
import type { NextRequest } from 'next/server';
import { getSupabase } from '../db/supabase';
import { verifyPassword } from '../db/password';

if (!process.env.ADMIN_SESSION_SECRET && process.env.NODE_ENV === 'production') {
  console.warn('[SECURITY WARNING] ADMIN_SESSION_SECRET is not set in production environment.');
}
const SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || 'dev_admin_session_secret_min_32_chars!';
// Never run production on the development fallback secret
if (process.env.NODE_ENV === 'production' && process.env.VERCEL && SESSION_SECRET.startsWith('dev_')) {
  throw new Error('Session secret is not configured');
}
const SESSION_COOKIE_NAME = 'retu_admin_token';

export interface AdminSession {
  adminId: string;
  email: string;
  role: string;
  name: string;
  expiresAt: number;
  /** Server-side session id (random; checked against admin_sessions) */
  sid?: string;
}

export function createAdminToken(session: Omit<AdminSession, 'expiresAt'>): string {
  // Matches the session row's 12-hour absolute limit
  const expiresAt = Date.now() + 12 * 60 * 60 * 1000;
  const payload = JSON.stringify({ ...session, expiresAt });
  const b64Payload = Buffer.from(payload).toString('base64url');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(b64Payload).digest('base64url');
  return `${b64Payload}.${signature}`;
}

export function verifyAdminToken(token: string): AdminSession | null {
  try {
    const [b64Payload, signature] = token.split('.');
    if (!b64Payload || !signature) return null;

    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(b64Payload).digest('base64url');
    const a = Buffer.from(signature);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const payload = JSON.parse(Buffer.from(b64Payload, 'base64url').toString('utf8')) as AdminSession;
    if (Date.now() > payload.expiresAt) return null;

    return payload;
  } catch {
    return null;
  }
}

export function getAdminFromRequest(req: NextRequest): AdminSession | null {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

export async function authenticateAdminCredentials(email: string, password: string): Promise<AdminSession | null> {
  const sb = getSupabase();
  const { data: admin, error } = await sb
    .from('admin_users')
    .select('*')
    .eq('email', email.toLowerCase().trim())
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!admin) return null;

  const valid = verifyPassword(password, admin.password_hash, admin.password_salt);
  if (!valid) return null;

  // Update last login
  await sb.from('admin_users').update({ last_login_at: new Date().toISOString() }).eq('id', admin.id);

  return {
    adminId: admin.id,
    email: admin.email,
    role: admin.role,
    name: admin.name,
    expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
}

export { SESSION_COOKIE_NAME };


/** Password check only; returns the admin row (with two-step fields) or null. */
export async function checkAdminPassword(email: string, password: string): Promise<any | null> {
  const { data: admin, error } = await getSupabase()
    .from('admin_users')
    .select('*')
    .eq('email', email.toLowerCase().trim())
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!admin || !verifyPassword(password, admin.password_hash, admin.password_salt)) return null;
  return admin;
}

export async function updateAdminTotp(adminId: string, fields: Record<string, any>): Promise<void> {
  const { error } = await getSupabase().from('admin_users').update(fields).eq('id', adminId);
  if (error) throw new Error(error.message);
}
