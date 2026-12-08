import { cachedActivePlans, cachedSellablePacks } from '@/lib/cache';
import { publicError } from '@/lib/publicError';
import { NextRequest, NextResponse, after } from 'next/server';
import { listAddresses, validateAddress, applyOrderAddressToMany, getEditableSubscriptionOrders } from '@/lib/db/addresses';
import { getOrdersByIds } from '@/lib/db/service';
import { getSupabase } from '@/lib/db/supabase';
import { getCustomerFromRequest } from '@/lib/auth/customer';
import {
  getSubscriptionsByCustomer,
  getSubscriptionById,
  updateSubscriptionAddress,
  setSubscriptionFlags,
  setSubscriptionSkip,
  cycleTotalPaise,
  getActivePlans,
  getPlanById,
  getSellablePacks,
  validateMix,
  setBoxMix,
  setPendingPlan,
  ensureRazorpayPlan,
} from '@/lib/db/subscriptions';
import { normaliseMix } from '@/lib/packs';
import {
  cancelRazorpaySubscription,
  pauseRazorpaySubscription,
  resumeRazorpaySubscription,
  changeRazorpaySubscriptionPlan,
} from '@/lib/payments/razorpay';

// Changes to the next box close 48 hours before it is charged and dispatched
const EDIT_CUTOFF_MS = 48 * 60 * 60 * 1000;
import { sendSubscriptionCancelledEmail, sendAddressChangedAlert } from '@/lib/notifications/email';

export async function GET(req: NextRequest) {
  const customer = await getCustomerFromRequest(req);
  if (!customer) return NextResponse.json({ success: false, error: 'Please sign in' }, { status: 401 });
  try {
    const subs = await getSubscriptionsByCustomer(customer.id);
    // Every subscription's boxes in one query (not one query per subscription)
    const boxRows = subs.length
      ? ((await getSupabase().from('orders').select('id, subscription_id, order_reference, total_paise, fulfilment_status, created_at').in('subscription_id', subs.map((s) => s.id)).order('created_at', { ascending: false })).data || [])
      : [];
    const boxesBySub = new Map<string, any[]>();
    for (const o of boxRows as any[]) boxesBySub.set(o.subscription_id, [...(boxesBySub.get(o.subscription_id) || []), o]);
    const withOrders = await Promise.all(
      subs.map(async (s) => ({
        ...s,
        cycle_total_paise: s.plan ? cycleTotalPaise(s.plan) : null,
        orders: (boxesBySub.get(s.id) || []).map((o) => ({
          id: o.id,
          order_reference: o.order_reference,
          total_paise: o.total_paise,
          fulfilment_status: o.fulfilment_status,
          created_at: o.created_at,
        })),
      }))
    );
    const [plans, sellable] = await Promise.all([cachedActivePlans(), cachedSellablePacks()]);
    const enriched = withOrders.map((s: any) => ({
      ...s,
      box_mix: s.plan ? normaliseMix(s.box_mix, s.plan.packs_per_cycle, s.plan.variant_id) : s.box_mix,
      edit_until: s.next_charge_at ? new Date(new Date(s.next_charge_at).getTime() - EDIT_CUTOFF_MS).toISOString() : null,
    }));
    return NextResponse.json({
      success: true,
      subscriptions: enriched,
      plans: plans.map((p) => ({ id: p.id, name: p.name, interval_weeks: p.interval_weeks, packs_per_cycle: p.packs_per_cycle, cycle_total_paise: cycleTotalPaise(p) })),
      sellable: Object.keys(sellable),
    });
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
    const { subscriptionId, action, address, addressId, mix, scope, planId } = await req.json();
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
      if (!nextCharge || nextCharge.getTime() - Date.now() < EDIT_CUTOFF_MS) {
        return NextResponse.json(
          { success: false, error: 'Your next box is less than 48 hours away, so it can no longer be skipped. You can skip the one after it once it has been charged.' },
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
        return NextResponse.json({ success: false, error: publicError(e, 'Something went wrong. Please try again.') }, { status: 400 });
      }
      const updated = await updateSubscriptionAddress(sub.id, a);
      const pendingBoxes = await getEditableSubscriptionOrders(sub.id);
      // All boxes updated together, then reloaded together (no per-box queries)
      await applyOrderAddressToMany(pendingBoxes, a, `customer:${customer.id}`);
      const afterById = new Map((await getOrdersByIds(pendingBoxes.map((b) => b.id))).map((o) => [o.id, o]));
      for (const box of pendingBoxes) {
        const after = afterById.get(box.id);
        if (after) sendAddressChangedAlert(after, box).catch(console.error);
      }
      return NextResponse.json({ success: true, subscription: updated, updatedBoxes: pendingBoxes.map((b) => b.order_reference) });
    }

    // Choose a pack for each week: for the next box only, or for this and every future box
    if (action === 'mix') {
      if (!['active', 'authenticated', 'paused'].includes(sub.status)) {
        return NextResponse.json({ success: false, error: 'This subscription is not active' }, { status: 400 });
      }
      const pendingPlan = sub.pending_plan_id ? await getPlanById(sub.pending_plan_id) : null;
      const plan = pendingPlan || sub.plan;
      if (!plan) return NextResponse.json({ success: false, error: 'Plan not found' }, { status: 400 });
      let clean: string[];
      try {
        clean = await validateMix(mix, plan);
      } catch (e: any) {
        return NextResponse.json({ success: false, error: publicError(e, 'Something went wrong. Please try again.') }, { status: 400 });
      }
      const s2 = scope === 'all' ? 'all' : 'next';
      const tooLate = sub.next_charge_at && new Date(sub.next_charge_at).getTime() - Date.now() < EDIT_CUTOFF_MS;
      if (s2 === 'next' && tooLate) {
        return NextResponse.json(
          { success: false, error: 'Your next box can no longer be changed (it closes 48 hours before dispatch). Choose “This and every future box” to change the boxes after it.' },
          { status: 400 }
        );
      }
      return NextResponse.json({ success: true, subscription: await setBoxMix(sub.id, clean, s2), appliesFrom: tooLate ? 'following' : 'next' });
    }

    // Switch between every 2 and every 4 weeks, from the next box
    if (action === 'plan') {
      if (!['active', 'authenticated'].includes(sub.status)) {
        return NextResponse.json({ success: false, error: 'Only an active subscription can change plan' }, { status: 400 });
      }
      const target = await getPlanById(String(planId || ''));
      if (!target || !target.is_active) return NextResponse.json({ success: false, error: 'This plan is not available' }, { status: 400 });
      if (target.id === sub.plan_id) {
        if (sub.pending_plan_id) {
          const rzpPlan = await ensureRazorpayPlan(target);
          await changeRazorpaySubscriptionPlan(rzpId, rzpPlan, target.total_cycles - (sub.paid_count || 0));
          return NextResponse.json({ success: true, subscription: await setPendingPlan(sub.id, null) });
        }
        return NextResponse.json({ success: true, subscription: sub });
      }
      if (sub.next_charge_at && new Date(sub.next_charge_at).getTime() - Date.now() < EDIT_CUTOFF_MS) {
        return NextResponse.json({ success: false, error: 'Your next box is within 48 hours of dispatch. Try again after it has been charged.' }, { status: 400 });
      }
      const rzpPlan = await ensureRazorpayPlan(target);
      try {
        await changeRazorpaySubscriptionPlan(rzpId, rzpPlan, target.total_cycles - (sub.paid_count || 0));
      } catch (e: any) {
        const why = e?.error?.description || e?.message || '';
        console.error('[PLAN CHANGE ERROR]', why);
        return NextResponse.json(
          { success: false, error: 'This page is out of date. Please refresh the page and press the plan button again.' },
          { status: 400 }
        );
      }
      return NextResponse.json({ success: true, subscription: await setPendingPlan(sub.id, target.id) });
    }

    return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
  } catch (err: any) {
    console.error('[CUSTOMER SUBSCRIPTION ACTION ERROR]', err);
    // Custom wording only: provider messages never reach the customer
    return NextResponse.json({ success: false, error: 'We couldn’t update your subscription right now. Please try again in a few minutes.' }, { status: 500 });
  }
}
