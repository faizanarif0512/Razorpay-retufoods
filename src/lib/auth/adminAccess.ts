import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getSupabase } from '../db/supabase';
import { verifyAdminToken, SESSION_COOKIE_NAME, AdminSession } from './admin';

// Admin access control: roles, revocable server-side sessions, and an audit trail.
//
// owner = master control (everything). ops = day-to-day operations only.
export type AdminRole = 'owner' | 'ops';

export type Permission =
  | 'orders.view' // order list, details, export, dashboard counts
  | 'orders.fulfil' // fulfilment status, tracking, batch allocation
  | 'orders.money' // refunds, cancellations, cancellation decisions
  | 'inventory.stock' // stock levels and batches
  | 'catalogue.edit' // prices, switching products and packs on or off
  | 'subscriptions.view'
  | 'analytics' // revenue analytics (Overview)
  | 'locations' // delivery PIN codes
  | 'marketing'
  | 'settings' // site switches, team, audit log
  | 'team';

const OPS: Permission[] = ['orders.view', 'orders.fulfil', 'inventory.stock', 'subscriptions.view'];

export function can(role: string | undefined, p: Permission): boolean {
  if (role === 'owner') return true;
  if (role === 'ops') return OPS.includes(p);
  return false;
}

export const IDLE_MS = 2 * 60 * 60 * 1000; // signed out after 2 hours without activity
export const ABSOLUTE_MS = 12 * 60 * 60 * 1000; // and always after 12 hours

const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const clientIp = (req: NextRequest) => req.headers.get('x-forwarded-for')?.split(',')[0].trim() || null;

/** Creates a session row; the cookie carries only its random id (stored hashed). */
export async function createAdminSession(adminId: string, req: NextRequest): Promise<string> {
  const sid = crypto.randomBytes(24).toString('base64url');
  const now = Date.now();
  const { error } = await getSupabase().from('admin_sessions').insert({
    id: sha(sid),
    admin_id: adminId,
    created_at: new Date(now).toISOString(),
    last_seen_at: new Date(now).toISOString(),
    expires_at: new Date(now + ABSOLUTE_MS).toISOString(),
    ip_address: clientIp(req),
    user_agent: (req.headers.get('user-agent') || '').slice(0, 200),
  });
  if (error) throw new Error(error.message);
  return sid;
}

export async function revokeAdminSession(token: string | undefined): Promise<void> {
  const s = token ? verifyAdminToken(token) : null;
  if (!s?.sid) return;
  await getSupabase().from('admin_sessions').update({ revoked_at: new Date().toISOString() }).eq('id', sha(s.sid));
}

/** Signs an admin out of every device; `keepSid` keeps the caller's own current session. */
export async function revokeAllSessions(adminId: string, keepSid?: string): Promise<void> {
  let q = getSupabase().from('admin_sessions').update({ revoked_at: new Date().toISOString() }).eq('admin_id', adminId).is('revoked_at', null);
  if (keepSid) q = q.neq('id', sha(keepSid));
  await q;
}

export interface AdminContext extends AdminSession {
  role: AdminRole;
}

/** Checks the signed cookie, the live session row and the admin's current role and status. */
async function resolve(token: string | undefined): Promise<AdminContext | null> {
  const s = token ? verifyAdminToken(token) : null;
  if (!s?.sid) return null;
  const sb = getSupabase();
  const { data: row } = await sb
    .from('admin_sessions')
    .select('id, admin_id, last_seen_at, expires_at, revoked_at, admin:admin_users(id, email, name, role, is_active)')
    .eq('id', sha(s.sid))
    .maybeSingle();
  const admin: any = (row as any)?.admin;
  if (!row || row.revoked_at || !admin?.is_active || admin.id !== s.adminId) return null;
  const now = Date.now();
  if (now > new Date(row.expires_at).getTime() || now - new Date(row.last_seen_at).getTime() > IDLE_MS) return null;
  // Keep the session alive (at most once a minute)
  if (now - new Date(row.last_seen_at).getTime() > 60_000) {
    sb.from('admin_sessions').update({ last_seen_at: new Date(now).toISOString() }).eq('id', row.id).then(() => {});
  }
  return { ...s, adminId: admin.id, email: admin.email, name: admin.name, role: admin.role };
}

export const getAdminContext = (req: NextRequest) => resolve(req.cookies.get(SESSION_COOKIE_NAME)?.value);
export const getAdminContextFromCookies = async () => resolve((await cookies()).get(SESSION_COOKIE_NAME)?.value);

/**
 * Use at the top of every admin API route:
 *   const ctx = await requireAdmin(req, 'orders.view'); if (ctx instanceof NextResponse) return ctx;
 * Every change (non-GET) is written to the audit log.
 */
export async function requireAdmin(req: NextRequest, permission: Permission): Promise<AdminContext | NextResponse> {
  const ctx = await getAdminContext(req);
  if (!ctx) return NextResponse.json({ success: false, error: 'Please sign in again.' }, { status: 401 });
  if (!can(ctx.role, permission)) {
    return NextResponse.json({ success: false, error: 'Your account doesn’t have access to this.' }, { status: 403 });
  }
  // Forged cross-site requests: changes must come from our own pages
  if (req.method !== 'GET') {
    const origin = req.headers.get('origin');
    if (origin && origin !== new URL(req.url).origin) {
      return NextResponse.json({ success: false, error: 'Request blocked.' }, { status: 403 });
    }
    audit(ctx, req).catch(() => {});
  }
  return ctx;
}

async function audit(ctx: AdminContext, req: NextRequest): Promise<void> {
  const path = new URL(req.url).pathname.replace(/^\/api\/admin\/?/, '');
  const parts = path.split('/').filter(Boolean);
  await getSupabase().from('audit_logs').insert({
    id: `aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    actor_type: ctx.role,
    actor_id: ctx.adminId,
    action: `${req.method} ${path}`,
    entity_type: parts[0] || 'admin',
    entity_id: parts[1] || null,
    details_json: null,
    ip_address: clientIp(req),
  });
}

/** For actions recorded outside a route guard (sign-in, sign-out). */
export async function auditEvent(adminId: string, role: string, action: string, req: NextRequest): Promise<void> {
  await getSupabase().from('audit_logs').insert({
    id: `aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    actor_type: role,
    actor_id: adminId,
    action,
    entity_type: 'session',
    entity_id: null,
    details_json: null,
    ip_address: clientIp(req),
  });
}
