import { comingSoonBlock } from '@/lib/comingSoon';
import { NextRequest, NextResponse } from 'next/server';
import { findOrCreateCustomerOAuth, hasRealPhone } from '@/lib/db/service';
import { getSupabase } from '@/lib/db/supabase';
import { listAddresses } from '@/lib/db/addresses';
import { createCustomerToken, COOKIE_NAME, SESSION_MAX_AGE_SECONDS } from '@/lib/auth/customer';

// Exchanges a Supabase Auth session (from Google OAuth) for a store customer session.
// The access token is verified with Supabase, so the email cannot be spoofed by the client.
export async function POST(req: NextRequest) {
  const closed = await comingSoonBlock(req);
  if (closed) return closed;
  try {
    const { accessToken } = await req.json();
    if (!accessToken) {
      return NextResponse.json({ success: false, error: 'Missing Google session' }, { status: 400 });
    }

    const { data, error } = await getSupabase().auth.getUser(accessToken);
    const user = data?.user;
    // Only a confirmed Google sign-in counts: never a plain email sign-up made with the public key
    const viaGoogle = user?.app_metadata?.provider === 'google' || (user?.identities || []).some((i: any) => i.provider === 'google');
    if (error || !user?.email || !viaGoogle || !user.email_confirmed_at) {
      return NextResponse.json({ success: false, error: 'Google session is invalid or expired' }, { status: 401 });
    }

    const customer = await findOrCreateCustomerOAuth({
      email: user.email.toLowerCase(),
      name: user.user_metadata?.full_name || user.user_metadata?.name || 'Google Customer',
    });

    // Google gives no phone or address, so send the customer to "Complete your profile" until both exist
    const addresses = await listAddresses(customer.id).catch(() => []);
    const needsProfile = !hasRealPhone(customer) || addresses.length === 0;

    const token = createCustomerToken(customer.id);
    const response = NextResponse.json({
      success: true,
      customer,
      needsProfile,
      message: 'Signed in with Google successfully',
    });

    response.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE_SECONDS,
    });

    return response;
  } catch (err: any) {
    console.error('[GOOGLE AUTH API ERROR]:', err);
    return NextResponse.json({ success: false, error: 'Google sign-in failed' }, { status: 500 });
  }
}
