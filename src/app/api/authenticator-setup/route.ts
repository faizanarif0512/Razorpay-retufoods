import { NextRequest, NextResponse } from 'next/server';
import { describeInvite, confirmInvite } from '@/lib/auth/authenticators';
import { isLoginBlocked, recordLoginFailure, TOO_MANY_ATTEMPTS } from '@/lib/auth/rateLimit';

// Public on purpose: the one-time setup link (24 h, single use) is the credential.
const BAD = 'This setup link is invalid, already used or expired. Ask the owner for a new one.';

export async function GET(req: NextRequest) {
  const info = await describeInvite(req.nextUrl.searchParams.get('token') || '');
  if (!info) return NextResponse.json({ success: false, error: BAD }, { status: 400 });
  return NextResponse.json({ success: true, ...info });
}

export async function POST(req: NextRequest) {
  const { token, code } = await req.json().catch(() => ({}));
  const key = String(token || '').slice(0, 12);
  if (isLoginBlocked(req, 'authsetup', key)) return NextResponse.json({ success: false, error: TOO_MANY_ATTEMPTS }, { status: 429 });
  const r = await confirmInvite(String(token || ''), String(code || ''));
  if (!r.ok) {
    recordLoginFailure(req, 'authsetup', key);
    return NextResponse.json({ success: false, error: r.email ? 'That code didn’t match. Check the app and enter the newest code.' : BAD }, { status: 400 });
  }
  return NextResponse.json({ success: true, email: r.email });
}
