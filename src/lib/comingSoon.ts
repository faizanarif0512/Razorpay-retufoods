import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { isComingSoon } from '@/lib/db/settings';
import { getAdminFromRequest, verifyAdminToken, SESSION_COOKIE_NAME } from '@/lib/auth/admin';

// Coming Soon mode closes the shop to the public. Signed-in admins still see and use it.

export const COMING_SOON_MESSAGE = 'Our store is opening soon. Join the waitlist to hear the moment we launch.';

/** For shop pages (server components): true when this visitor should see the Coming Soon page */
export async function shopClosedForVisitor(): Promise<boolean> {
  if (!(await isComingSoon())) return false;
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  return !(token && verifyAdminToken(token));
}

/** For APIs that buy, subscribe or sign up: a 503 response when the shop is closed, else null */
export async function comingSoonBlock(req: NextRequest): Promise<NextResponse | null> {
  if (!(await isComingSoon()) || getAdminFromRequest(req)) return null;
  return NextResponse.json({ success: false, comingSoon: true, error: COMING_SOON_MESSAGE }, { status: 503 });
}
