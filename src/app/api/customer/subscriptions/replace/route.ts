import { NextRequest, NextResponse } from 'next/server';
import { getCustomerFromRequest } from '@/lib/auth/customer';
import {
  getSubscriptionById,
  getPlanById,
  createReplacementSubscription,
  syncSubscriptionFromRazorpay,
  setSubscriptionFlags,
  setSubscriptionSkip,
} from '@/lib/db/subscriptions';
import { verifySubscriptionSignature, fetchRazorpaySubscription, cancelRazorpaySubscription } from '@/lib/payments/razorpay';

// Change plan or payment method from the next box.
// POST { subscriptionId, planId? }          → starts a new mandate (opens the secure payment window)
// POST { confirm: true, newSubscriptionId, razorpayPaymentId, razorpaySubscriptionId, razorpaySignature }
//                                           → new mandate authorised: it takes over, the old one stops
const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });

export async function POST(req: NextRequest) {
  const customer = await getCustomerFromRequest(req);
  if (!customer) return fail('Please sign in again.', 401);
  try {
    const body = await req.json();

    if (body.confirm) {
      const next = await getSubscriptionById(String(body.newSubscriptionId || ''));
      if (!next || next.customer_id !== customer.id || next.razorpay_subscription_id !== body.razorpaySubscriptionId || !next.replaces_subscription_id) {
        return fail('We couldn’t find that change. Please try again.', 404);
      }
      if (!verifySubscriptionSignature({ razorpaySubscriptionId: body.razorpaySubscriptionId, razorpayPaymentId: body.razorpayPaymentId, razorpaySignature: body.razorpaySignature })) {
        return fail('We couldn’t confirm the authorisation. Nothing has changed.');
      }
      const entity = await fetchRazorpaySubscription(next.razorpay_subscription_id!);
      await syncSubscriptionFromRazorpay(next, entity, 'authenticated');
      // The new mandate is in place: stop the old one now (its paid boxes still ship)
      const old = await getSubscriptionById(next.replaces_subscription_id);
      if (old && !['cancelled', 'completed', 'expired'].includes(old.status)) {
        if (old.razorpay_subscription_id) await cancelRazorpaySubscription(old.razorpay_subscription_id, false);
        if (old.skip_resume_at) await setSubscriptionSkip(old.id, null, null);
        await setSubscriptionFlags(old.id, { status: 'cancelled', cancel_at_cycle_end: false });
      }
      return NextResponse.json({ success: true, subscription: await getSubscriptionById(next.id) });
    }

    const old = await getSubscriptionById(String(body.subscriptionId || ''));
    if (!old || old.customer_id !== customer.id) return fail('Subscription not found', 404);
    if (!['active', 'authenticated'].includes(old.status) || old.cancel_at_cycle_end) {
      return fail('Only an active subscription can be changed. Resume it first if it’s paused.');
    }
    const plan = await getPlanById(String(body.planId || old.plan_id));
    if (!plan || !plan.is_active) return fail('This plan is not available');

    const { subscription, isSimulator } = await createReplacementSubscription(old, plan);
    if (isSimulator) return fail('Payments aren’t set up on this site yet.');
    return NextResponse.json({
      success: true,
      newSubscriptionId: subscription.id,
      razorpaySubscriptionId: subscription.razorpay_subscription_id,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      planName: plan.name,
      startsOn: old.next_charge_at,
      customer: { name: old.customer_name, email: customer.email, phone: (customer.phone || '').replace(/\D/g, '').slice(-10) },
    });
  } catch (err: any) {
    console.error('[SUBSCRIPTION REPLACE ERROR]', err?.error?.description || err?.message || err);
    // Custom wording only: provider messages never reach the customer
    const known = typeof err?.message === 'string' && /48 hours|next box date|not available/.test(err.message);
    return fail(known ? err.message : 'We couldn’t make this change right now. Please try again in a few minutes.', known ? 400 : 500);
  }
}
