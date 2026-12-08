import { publicError } from '@/lib/publicError';
import { recordTermsAcceptance } from '@/lib/db/consents';
import { receiverPhone, isValidReceiverPhone } from '@/lib/receiverPhone';
import { comingSoonBlock } from '@/lib/comingSoon';
import { NextRequest, NextResponse } from 'next/server';
import { checkPincode, NOT_SERVICEABLE_MESSAGE } from '@/lib/db/pincodes';
import { rememberAddress } from '@/lib/db/addresses';
import { getCustomerFromRequest } from '@/lib/auth/customer';
import { updateCustomerProfile } from '@/lib/db/service';
import { getPlanById, createPendingSubscription, cycleTotalPaise, hasLiveSubscription, validateMix } from '@/lib/db/subscriptions';
import { getSupabase } from '@/lib/db/supabase';

// Starts a subscription checkout: saves a pending subscription and returns the Razorpay
// subscription id that the browser opens in Razorpay Checkout to set up the mandate.
export async function POST(req: NextRequest) {
  const closed = await comingSoonBlock(req);
  if (closed) return closed;
  try {
    const customer = await getCustomerFromRequest(req);
    if (!customer) {
      return NextResponse.json({ success: false, requiresLogin: true, error: 'Please sign in to subscribe.' }, { status: 401 });
    }

    const body = await req.json();
    if (body?.accept_terms !== true) {
      return NextResponse.json({ success: false, error: 'Please confirm you are 18 or older and agree to the Terms, Refund Policy and Privacy Policy.' }, { status: 400 });
    }
    const { plan_id, pack_variant_id, name, phone, receiver_phone, address_line1, address_line2, city, state, postal_code } = body || {};

    if (!name?.trim()) return NextResponse.json({ success: false, error: 'Full name is required' }, { status: 400 });
    if (!phone || phone.replace(/\D/g, '').length < 10) {
      return NextResponse.json({ success: false, error: 'Valid 10-digit phone number is required' }, { status: 400 });
    }
    if (!isValidReceiverPhone(receiver_phone)) {
      return NextResponse.json({ success: false, error: 'Receiver’s phone must be a valid 10-digit mobile number' }, { status: 400 });
    }
    if (!address_line1?.trim() || !city?.trim() || !state?.trim()) {
      return NextResponse.json({ success: false, error: 'Delivery address, city and state are required' }, { status: 400 });
    }
    if (!/^\d{6}$/.test((postal_code || '').trim())) {
      return NextResponse.json({ success: false, error: 'Valid 6-digit PIN code is required' }, { status: 400 });
    }

    const pin = await checkPincode(postal_code);
    if (!pin.serviceable) {
      return NextResponse.json(
        { success: false, notServiceable: true, error: pin.valid ? NOT_SERVICEABLE_MESSAGE : 'This PIN code doesn’t look right. Please check it.' },
        { status: 400 }
      );
    }

    const plan = await getPlanById(plan_id);
    if (!plan || !plan.is_active) {
      return NextResponse.json({ success: false, error: 'This plan is not available' }, { status: 400 });
    }

    if (await hasLiveSubscription(customer.id)) {
      return NextResponse.json(
        { success: false, error: 'You already have a subscription. Manage it from My Account → Subscriptions.' },
        { status: 409 }
      );
    }

    // The pack chosen on the product page fills every week of the box (editable later in the account)
    const packVariant = (typeof pack_variant_id === 'string' && pack_variant_id) || plan.variant_id;
    let mix: string[];
    try {
      mix = await validateMix(Array(plan.packs_per_cycle).fill(packVariant), plan);
    } catch (e: any) {
      return NextResponse.json({ success: false, error: publicError(e, 'Something went wrong. Please try again.') }, { status: 400 });
    }
    const { data: variant } = await getSupabase().from('product_variants').select('stock_quantity, is_active').eq('id', packVariant).single();
    if (!variant || variant.stock_quantity < plan.packs_per_cycle) {
      return NextResponse.json({ success: false, error: 'This pack is temporarily out of stock. Please try again soon.' }, { status: 409 });
    }

    const address = { name, phone, receiver_phone: receiverPhone(receiver_phone, phone), address_line1, address_line2, city, state, postal_code };
    await updateCustomerProfile(customer.id, { name, phone, address_line1, address_line2, city, state, postal_code } as any);
    await recordTermsAcceptance(customer.id, 'subscribe');
    await rememberAddress(customer.id, { name, phone: address.receiver_phone || phone, address_line1, address_line2: address_line2 || null, city, state, postal_code });
    const { subscription, isSimulator } = await createPendingSubscription(customer, plan, address, mix);

    return NextResponse.json({
      success: true,
      subscriptionId: subscription.id,
      razorpaySubscriptionId: subscription.razorpay_subscription_id,
      isSimulator,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      planName: plan.name,
      cycleTotalPaise: cycleTotalPaise(plan),
      customer: { name: name.trim(), email: customer.email, phone: phone.trim() },
    });
  } catch (err: any) {
    console.error('[SUBSCRIPTION CREATE ERROR]', err);
    const message = err?.error?.description || err?.message || 'Could not start the subscription';
    return NextResponse.json({ success: false, error: message }, { status: err?.status === 409 ? 409 : 500 });
  }
}
