import { NextRequest, NextResponse, after } from 'next/server';
import { listAddresses, validateAddress, applyOrderAddress, getEditableSubscriptionOrders } from '@/lib/db/addresses';
import { getOrderById } from '@/lib/db/service';
import { getCustomerFromRequest } from '@/lib/auth/customer';
import {
  getSubscriptionsByCustomer,
  getSubscriptionById,
  getOrdersForSubscription,
  updateSubscriptionAddress,
  setSubscriptionFlags,
  setSubscriptionSkip,
  cycleTotalPaise,
} from '@/lib/db/subscriptions';
import {
  cancelRazorpaySubscription,
  pauseRazorpaySubscription,
  resumeRazorpaySubscription,
} from '@/lib/payments/razorpay';
import { sendSubscriptionCancelledEmail, sendAddressChangedAlert } from '@/lib/notifications/email';

export async function GET(req: NextRequest) {
  const customer = await getCustomerFromRequest(req);
  if (!customer) return NextResponse.json({ success: false, error: 'Please sign in' }, { status: 401 });
  try {
    const subs = await getSubscriptionsByCustomer(customer.id);
    const withOrders = await Promise.all(
      subs.map(async (s) => ({
        ...s,
        cycle_total_paise: s.plan ? cycleTotalPaise(s.plan) : null,
        orders: (await getOrdersForSubscription(s.id)).map((o) => ({
          id: o.id,
          order_reference: o.order_reference,
          total_paise: o.total_paise,
          fulfilment_status: o.fulfilment_status,
          created_at: o.created_at,
        })),
      }))
    );
    return NextResponse.json({ success: true, subscriptions: withOrders });
  } catch (err: any) {
    console.error('[CUSTOMER SUBSCRIPTIONS ERROR]', err);
    return NextResponse.json({ success: false, error: 'Could not load subscriptions' }, { status: 500 });
  }
}

// action: cancel | pause | resume | skip | address
export async function POST(req: NextRequest) {
  const customer = await getCustomerFromRequest(req);
  if (!customer) return NextResponse.json({ success: false, error: 'Please sign in' }, { status: 401 });

  try {
    const { subscriptionId, action, address, addressId } = await req.json();
    const sub = await getSubscriptionById(subscriptionId);
    if (!sub || sub.customer_id !== customer.id || !sub.razorpay_subscription_id) {
      return NextResponse.json({ success: false, error: 'Subscription not found' }, { status: 404 });
    }
    const rzpId = sub.razorpay_subscription_id;

    if (action === 'cancel') {
      if (['cancelled', 'completed', 'expired'].includes(sub.status)) {
        return NextResponse.json({ success: false, error: 'This subscription has already ended' }, { status: 400 });
      }
      // Stop billing on Razorpay straight away. A box already paid for is its own order,
      // so it still ships; nothing further is charged.
      const atCycleEnd = false;
      await cancelRazorpaySubscription(rzpId, false);
      if (sub.skip_resume_at) await setSubscriptionSkip(sub.id, null, null);
      const updated = await setSubscriptionFlags(sub.id, { status: 'cancelled', cancel_at_cycle_end: false });
      after(() => sendSubscriptionCancelledEmail({
        customer_name: sub.customer_name,
        customer_email: sub.customer_email,
        planName: sub.plan?.name || 'subscription',
        cycleTotalPaise: sub.plan ? cycleTotalPaise(sub.plan) : 0,
        nextChargeAt: sub.next_charge_at,
        atCycleEnd,
      }).catch(console.error));
      return NextResponse.json({ success: true, subscription: updated });
    }

    if (action === 'pause') {
      if (sub.status !== 'active') {
        return NextResponse.json({ success: false, error: 'Only an active subscription can be paused' }, { status: 400 });
      }
      await pauseRazorpaySubscription(rzpId);
      return NextResponse.json({ success: true, subscription: await setSubscriptionFlags(sub.id, { status: 'paused' }) });
    }

    if (action === 'resume') {
      if (sub.status !== 'paused') {
        return NextResponse.json({ success: false, error: 'This subscription is not paused' }, { status: 400 });
      }
      await resumeRazorpaySubscription(rzpId);
      await setSubscriptionSkip(sub.id, null, null);
      return NextResponse.json({ success: true, subscription: await setSubscriptionFlags(sub.id, { status: 'active' }) });
    }

    // Skip one delivery: Razorpay can't skip a single charge, so pause now and let the daily job
    // (/api/cron/resume-skipped) resume the day after the skipped charge date.
    if (action === 'skip') {
      if (sub.status !== 'active' || sub.cancel_at_cycle_end) {
        return NextResponse.json({ success: false, error: 'Only an active subscription can skip a delivery' }, { status: 400 });
      }
      const nextCharge = sub.next_charge_at ? new Date(sub.next_charge_at) : null;
      if (!nextCharge || nextCharge.getTime() - Date.now() < 60 * 60 * 1000) {
        return NextResponse.json(
          { success: false, error: 'Your next delivery is already being processed. You can skip the one after it once it has been charged.' },
          { status: 400 }
        );
      }
      await pauseRazorpaySubscription(rzpId);
      const resumeAt = new Date(nextCharge.getTime() + 24 * 60 * 60 * 1000).toISOString();
      return NextResponse.json({ success: true, subscription: await setSubscriptionSkip(sub.id, nextCharge.toISOString(), resumeAt) });
    }

    // Subscription addresses can change at any time. The new address applies to every future box,
    // and also to any box from this subscription that is paid but not yet packed or dispatched.
    if (action === 'address') {
      let raw = address;
      if (addressId) {
        raw = (await listAddresses(customer.id)).find((x) => x.id === addressId);
        if (!raw) return NextResponse.json({ success: false, error: 'Saved address not found' }, { status: 404 });
      }
      let a;
      try {
        a = await validateAddress(raw || {}, true);
      } catch (e: any) {
        return NextResponse.json({ success: false, error: e.message }, { status: 400 });
      }
      const updated = await updateSubscriptionAddress(sub.id, a);
      const pendingBoxes = await getEditableSubscriptionOrders(sub.id);
      for (const box of pendingBoxes) {
        await applyOrderAddress(box, a, `customer:${customer.id}`);
        const after = await getOrderById(box.id);
        if (after) sendAddressChangedAlert(after, box).catch(console.error);
      }
      return NextResponse.json({ success: true, subscription: updated, updatedBoxes: pendingBoxes.map((b) => b.order_reference) });
    }

    return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
  } catch (err: any) {
    console.error('[CUSTOMER SUBSCRIPTION ACTION ERROR]', err);
    const message = err?.error?.description || err?.message || 'Could not update the subscription';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
