import { NextRequest, NextResponse } from 'next/server';
import { getPasswordResetCustomer, resetPasswordWithToken } from '@/lib/db/service';
import { createCustomerToken, COOKIE_NAME, SESSION_MAX_AGE_SECONDS } from '@/lib/auth/customer';

const BAD_LINK = 'This reset link is invalid or has expired. Please request a new one.';

// GET ?token=… tells the page whether the link still works, and for which email.
export async function GET(req: NextRequest) {
  const customer = await getPasswordResetCustomer(req.nextUrl.searchParams.get('token') || '');
  if (!customer) return NextResponse.json({ success: false, error: BAD_LINK }, { status: 400 });
  return NextResponse.json({ success: true, email: customer.email });
}

export async function POST(req: NextRequest) {
  try {
    const { token, password, confirmPassword } = await req.json();
    if (!password || String(password).length < 8) {
      return NextResponse.json({ success: false, error: 'Password must be at least 8 characters' }, { status: 400 });
    }
    if (password !== confirmPassword) {
      return NextResponse.json({ success: false, error: 'The two passwords do not match' }, { status: 400 });
    }
    const customer = await resetPasswordWithToken(String(token || ''), String(password));
    if (!customer) return NextResponse.json({ success: false, error: BAD_LINK }, { status: 400 });

    // Every older session is now signed out; sign this browser in with the new password.
    const response = NextResponse.json({ success: true, message: 'Your password has been updated.' });
    response.cookies.set(COOKIE_NAME, createCustomerToken(customer.id), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
    return response;
  } catch (err) {
    console.error('[RESET PASSWORD ERROR]', err);
    return NextResponse.json({ success: false, error: 'Could not reset the password. Please try again.' }, { status: 500 });
  }
}
