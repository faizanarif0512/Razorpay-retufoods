import { NextRequest, NextResponse } from 'next/server';
import { getCustomerFromRequest } from '@/lib/auth/customer';
import { getMarketingConsent, setMarketingConsent } from '@/lib/db/marketing';

// The signed-in customer's marketing email preference
export async function GET(req: NextRequest) {
  const customer = await getCustomerFromRequest(req);
  if (!customer) return NextResponse.json({ success: false, error: 'Not signed in' }, { status: 401 });
  return NextResponse.json({ success: true, optIn: await getMarketingConsent(customer.id) });
}

export async function PATCH(req: NextRequest) {
  const customer = await getCustomerFromRequest(req);
  if (!customer) return NextResponse.json({ success: false, error: 'Not signed in' }, { status: 401 });
  const { optIn, source } = await req.json().catch(() => ({}));
  await setMarketingConsent(customer.id, !!optIn, typeof source === 'string' ? source.slice(0, 40) : 'account');
  return NextResponse.json({ success: true, optIn: !!optIn });
}
