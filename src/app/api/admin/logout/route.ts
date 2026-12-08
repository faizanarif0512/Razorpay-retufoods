import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/auth/admin';
import { revokeAdminSession, getAdminContext, auditEvent } from '@/lib/auth/adminAccess';

// Signs out this device: the session row is revoked, so the cookie stops working everywhere
export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const ctx = await getAdminContext(req).catch(() => null);
  await revokeAdminSession(token).catch(() => {});
  if (ctx) auditEvent(ctx.adminId, ctx.role, 'logout', req).catch(() => {});
  const response = NextResponse.json({ success: true });
  response.cookies.delete(SESSION_COOKIE_NAME);
  return response;
}
