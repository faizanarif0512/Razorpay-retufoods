import { publicError } from '@/lib/publicError';
import { recordTermsAcceptance } from '@/lib/db/consents';
import { setMarketingConsent } from '@/lib/db/marketing';
import { comingSoonBlock } from '@/lib/comingSoon';
import { NextRequest, NextResponse, after } from 'next/server';
import { createCustomer } from '@/lib/db/service';
import { createCustomerToken, COOKIE_NAME, SESSION_MAX_AGE_SECONDS } from '@/lib/auth/customer';
import { sendCustomerWelcomeEmail } from '@/lib/notifications/email';

export async function POST(req: NextRequest) {
  const closed = await comingSoonBlock(req);
  if (closed) return closed;
  try {
    const body = await req.json();
    if (body?.accept_terms !== true) {
      return NextResponse.json({ success: false, error: 'Please confirm you are 18 or older and agree to the Terms, Refund Policy and Privacy Policy.' }, { status: 400 });
    }
    const { name, email, phone, password, address_line1, address_line2, city, state, postal_code } = body;

    if (!name || name.trim().length < 2) {
      return NextResponse.json({ success: false, error: 'Full name is required' }, { status: 400 });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return NextResponse.json({ success: false, error: 'Valid email address is required' }, { status: 400 });
    }
    if (!phone || phone.trim().length < 10) {
      return NextResponse.json({ success: false, error: 'Valid 10-digit phone number is required' }, { status: 400 });
    }
    if (!password || password.length < 8) {
      return NextResponse.json({ success: false, error: 'Password must be at least 8 characters long' }, { status: 400 });
    }

    const customer = await createCustomer({
      name,
      email,
      phone,
      password,
      address_line1,
      address_line2,
      city,
      state,
      postal_code,
    });

    await recordTermsAcceptance(customer.id, 'register');
    if (body.marketing_opt_in === true) await setMarketingConsent(customer.id, true, 'register');

    // Send transactional welcome email asynchronously
    after(() => sendCustomerWelcomeEmail(customer).catch((err) => console.error('[WELCOME EMAIL ERROR]:', err)));

    const token = createCustomerToken(customer.id);
    const response = NextResponse.json({
      success: true,
      customer,
      message: 'Account created successfully',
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
    return NextResponse.json({ success: false, error: publicError(err, 'Registration failed') }, { status: 400 });
  }
}
