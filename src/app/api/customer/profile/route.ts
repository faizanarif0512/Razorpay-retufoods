import { recordTermsAcceptance } from '@/lib/db/consents';
import { NextRequest, NextResponse } from 'next/server';
import { getCustomerFromRequest } from '@/lib/auth/customer';
import { updateCustomerProfile, PhoneLockError } from '@/lib/db/service';

// Saves the signed-in customer's name and mobile number (used by "Complete your profile").
export async function PATCH(req: NextRequest) {
  const customer = await getCustomerFromRequest(req);
  if (!customer) return NextResponse.json({ success: false, error: 'Please sign in' }, { status: 401 });
  try {
    const body = await req.json();
    const name = String(body.name || '').trim().slice(0, 100);
    const digits = String(body.phone || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    if (name.length < 2) return NextResponse.json({ success: false, error: 'Please enter your full name' }, { status: 400 });
    if (!/^[6-9]\d{9}$/.test(digits)) {
      return NextResponse.json({ success: false, error: 'Please enter a valid 10-digit Indian mobile number' }, { status: 400 });
    }
    const updated = await updateCustomerProfile(customer.id, { name, phone: `+91${digits}` });
    if (body?.accept_terms === true) await recordTermsAcceptance(customer.id, 'google_signup');
    return NextResponse.json({ success: true, customer: updated });
  } catch (err: any) {
    if (err instanceof PhoneLockError) return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    console.error('[PROFILE UPDATE ERROR]', err);
    return NextResponse.json({ success: false, error: 'Could not save your details' }, { status: 500 });
  }
}
