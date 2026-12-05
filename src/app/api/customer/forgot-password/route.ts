import { NextRequest, NextResponse } from 'next/server';
import { createPasswordReset } from '@/lib/db/service';
import { sendPasswordResetEmail } from '@/lib/notifications/email';
import { isLoginBlocked, recordLoginFailure, TOO_MANY_ATTEMPTS } from '@/lib/auth/rateLimit';

// Always answers the same way, so the form can't be used to find out who has an account.
const SENT = 'If an account exists for this email, a reset link is on its way. Please check your inbox and spam folder.';

export async function POST(req: NextRequest) {
  try {
    const { email } = await req.json();
    const clean = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      return NextResponse.json({ success: false, error: 'Please enter a valid email address' }, { status: 400 });
    }
    // Limits how many links one visitor can request for one address.
    if (isLoginBlocked(req, 'reset', clean)) {
      return NextResponse.json({ success: false, error: TOO_MANY_ATTEMPTS }, { status: 429 });
    }
    recordLoginFailure(req, 'reset', clean);

    const reset = await createPasswordReset(clean);
    if (reset) {
      const storeUrl = process.env.NEXT_PUBLIC_STORE_URL || req.nextUrl.origin;
      const resetUrl = `${storeUrl}/store/account/reset-password?token=${reset.token}`;
      await sendPasswordResetEmail(reset.customer, resetUrl);
    }
    return NextResponse.json({ success: true, message: SENT });
  } catch (err) {
    console.error('[FORGOT PASSWORD ERROR]', err);
    return NextResponse.json({ success: false, error: 'Could not send the reset link. Please try again.' }, { status: 500 });
  }
}
