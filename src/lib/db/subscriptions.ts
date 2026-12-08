import { PACKS, packByVariant, normaliseMix } from '@/lib/packs';
import { receiverPhone } from '@/lib/receiverPhone';
import crypto from 'crypto';
import { getSupabase, pgQuote } from './supabase';
import { getOrderById, getOrderByRazorpayPaymentId, generateOrderReference, markOrderPaid } from './service';
import type { Customer, Order } from '@/types';
import { createRazorpayPlan, createRazorpaySubscription, cancelRazorpaySubscription } from '../payments/razorpay';

export interface SubscriptionPlan {
  id: string;
  name: string;
  description: string | null;
  interval_weeks: number;
  variant_id: string;
  packs_per_cycle: number;
  price_paise: number;
  shipping_paise: number;
  total_cycles: number;
  razorpay_plan_id: string | null;
  razorpay_plan_amount_paise: number | null;
  is_active: boolean;
  sort_order: number;
}

export type SubscriptionStatus =
  | 'created' | 'authenticated' | 'active' | 'pending' | 'halted' | 'paused' | 'cancelled' | 'completed' | 'expired';

export interface Subscription {
  id: string;
  customer_id: string;
  plan_id: string;
  razorpay_subscription_id: string | null;
  status: SubscriptionStatus;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  shipping_address_line1: string;
  shipping_address_line2: string | null;
  shipping_city: string;
  shipping_state: string;
  shipping_postal_code: string;
  shipping_country: string;
  shipping_phone?: string | null;
  box_mix?: string[] | null;
  next_box_mix?: string[] | null;
  pending_plan_id?: string | null;
  replaces_subscription_id?: string | null;
  paid_count: number;
  current_start: string | null;
  current_end: string | null;
  next_charge_at: string | null;
  last_payment_failed_at: string | null;
  last_failure_reason: string | null;
  cancel_at_cycle_end: boolean;
  cancelled_at: string | null;
  skip_resume_at?: string | null;
  skipped_charge_at?: string | null;
  created_at: string;
  updated_at: string;
  plan?: SubscriptionPlan;
}

export interface ShippingAddress {
  name: string;
  phone: string;
  /** Receiver's phone when someone else takes the delivery */
  receiver_phone?: string | null;
  address_line1: string;
  address_line2?: string | null;
  city: string;
  state: string;
  postal_code: string;
}

// Statuses in which a subscription still counts as "the customer has a subscription"
export const LIVE_STATUSES: SubscriptionStatus[] = ['authenticated', 'active', 'pending', 'halted', 'paused'];

function newId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
}

function check<T>(res: { data: T; error: any }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

const SUB_WITH_PLAN = '*, plan:subscription_plans(*)';
const toIso = (unix?: number | null) => (unix ? new Date(unix * 1000).toISOString() : null);
export const cycleTotalPaise = (plan: SubscriptionPlan) => plan.price_paise + plan.shipping_paise;

// --- PLANS ---
export async function getActivePlans(): Promise<SubscriptionPlan[]> {
  return check(await getSupabase().from('subscription_plans').select('*').eq('is_active', true).order('sort_order')) as SubscriptionPlan[];
}

export async function getPlanById(id: string): Promise<SubscriptionPlan | null> {
  return check(await getSupabase().from('subscription_plans').select('*').eq('id', id).maybeSingle()) as SubscriptionPlan | null;
}

// Razorpay plans can't change price, so create a fresh one whenever our price no longer matches
export async function ensureRazorpayPlan(plan: SubscriptionPlan): Promise<string> {
  const amount = cycleTotalPaise(plan);
  if (plan.razorpay_plan_id && plan.razorpay_plan_amount_paise === amount) return plan.razorpay_plan_id;
  const razorpayPlanId = await createRazorpayPlan({
    intervalWeeks: plan.interval_weeks,
    amountPaise: amount,
    name: `mi-biotics ${plan.name}`,
    description: plan.description || plan.name,
  });
  check(await getSupabase().from('subscription_plans').update({
    razorpay_plan_id: razorpayPlanId,
    razorpay_plan_amount_paise: amount,
    updated_at: new Date().toISOString(),
  }).eq('id', plan.id));
  return razorpayPlanId;
}

// --- FIRST-TIME BUYER RULE ---
const phoneKey = (phone: string) => phone.replace(/\D/g, '').slice(-10);

// A customer is a first-time buyer only if no completed purchase or live subscription matches
// their account, email or phone number (so a new account can't reuse an old number for the trial)
export async function isFirstTimeBuyer(params: { customerId?: string | null; email: string; phone: string; address?: { line1: string; postalCode: string } }): Promise<boolean> {
  const sb = getSupabase();
  const email = params.email.trim().toLowerCase();
  const phone = phoneKey(params.phone);

  const filters = [`customer_email.eq.${pgQuote(email)}`];
  if (params.customerId) filters.push(`customer_id.eq.${pgQuote(params.customerId)}`);
  if (phone.length === 10) filters.push(`customer_phone.like.%${phone}`);

  const purchased = check(
    await sb.from('orders').select('id').in('payment_status', ['paid', 'partially_refunded', 'refunded']).or(filters.join(',')).limit(1)
  ) as any[];
  if (purchased.length > 0) return false;

  // Same delivery address (house/street line + PIN code) also counts as having bought before
  if (params.address?.line1 && /^\d{6}$/.test(params.address.postalCode || '')) {
    const key = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const sameArea = check(
      await sb.from('orders').select('shipping_address_line1').eq('shipping_postal_code', params.address.postalCode).in('payment_status', ['paid', 'partially_refunded', 'refunded']).limit(500)
    ) as any[];
    if (sameArea.some((o) => key(o.shipping_address_line1) === key(params.address!.line1))) return false;
  }

  const subs = check(
    await sb.from('subscriptions').select('id').in('status', LIVE_STATUSES).or(filters.join(',')).limit(1)
  ) as any[];
  return subs.length === 0;
}

// --- SUBSCRIPTION LIFECYCLE ---
export async function getSubscriptionById(id: string): Promise<Subscription | null> {
  return check(await getSupabase().from('subscriptions').select(SUB_WITH_PLAN).eq('id', id).maybeSingle()) as Subscription | null;
}

export async function getSubscriptionByRazorpayId(razorpaySubscriptionId: string): Promise<Subscription | null> {
  return check(
    await getSupabase().from('subscriptions').select(SUB_WITH_PLAN).eq('razorpay_subscription_id', razorpaySubscriptionId).maybeSingle()
  ) as Subscription | null;
}

// Hides checkouts the customer opened but never completed
export async function getSubscriptionsByCustomer(customerId: string): Promise<Subscription[]> {
  return check(
    await getSupabase().from('subscriptions').select(SUB_WITH_PLAN).eq('customer_id', customerId).neq('status', 'created').order('created_at', { ascending: false })
  ) as Subscription[];
}

export async function getAllSubscriptionsAdmin(): Promise<Subscription[]> {
  return check(
    await getSupabase().from('subscriptions').select(SUB_WITH_PLAN).neq('status', 'created').order('created_at', { ascending: false })
  ) as Subscription[];
}

export async function hasLiveSubscription(customerId: string): Promise<boolean> {
  const rows = check(
    await getSupabase().from('subscriptions').select('id').eq('customer_id', customerId).in('status', LIVE_STATUSES).limit(1)
  ) as any[];
  return rows.length > 0;
}

export async function createPendingSubscription(
  customer: Customer,
  plan: SubscriptionPlan,
  address: ShippingAddress,
  mix?: string[]
): Promise<{ subscription: Subscription; isSimulator: boolean }> {
  const razorpayPlanId = await ensureRazorpayPlan(plan);
  const id = newId('sub');
  const now = new Date().toISOString();

  check(await getSupabase().from('subscriptions').insert({
    id,
    customer_id: customer.id,
    plan_id: plan.id,
    status: 'created',
    customer_name: address.name.trim(),
    customer_email: customer.email.toLowerCase(),
    customer_phone: address.phone.trim(),
    shipping_address_line1: address.address_line1.trim(),
    shipping_address_line2: address.address_line2?.trim() || null,
    shipping_city: address.city.trim(),
    shipping_state: address.state.trim(),
    shipping_postal_code: address.postal_code.trim(),
    shipping_phone: receiverPhone(address.receiver_phone, address.phone),
    box_mix: mix && mix.length ? mix : null,
    created_at: now,
    updated_at: now,
  }));

  const razorpay = await createRazorpaySubscription({
    planId: razorpayPlanId,
    totalCount: plan.total_cycles,
    notes: { internal_subscription_id: id, customer_id: customer.id, plan: plan.name },
  });

  check(await getSupabase().from('subscriptions').update({ razorpay_subscription_id: razorpay.id }).eq('id', id));
  const subscription = await getSubscriptionById(id);
  if (!subscription) throw new Error('Subscription could not be saved');
  return { subscription, isSimulator: razorpay.isSimulator };
}

// Mirrors Razorpay's view of the subscription (status, cycle dates, charges so far)
export async function syncSubscriptionFromRazorpay(sub: Subscription, entity: any, statusOverride?: SubscriptionStatus): Promise<Subscription> {
  const update: Record<string, any> = { updated_at: new Date().toISOString() };
  const status = statusOverride || entity?.status;
  if (status) update.status = status;
  if (entity) {
    if (typeof entity.paid_count === 'number') update.paid_count = entity.paid_count;
    if (entity.current_start) update.current_start = toIso(entity.current_start);
    if (entity.current_end) update.current_end = toIso(entity.current_end);
    update.next_charge_at = toIso(entity.charge_at);
  }
  if (status === 'active') {
    update.last_payment_failed_at = null;
    update.last_failure_reason = null;
  }
  if (status === 'cancelled' || status === 'completed' || status === 'expired') {
    update.cancelled_at = sub.cancelled_at || new Date().toISOString();
    update.next_charge_at = null;
  }
  check(await getSupabase().from('subscriptions').update(update).eq('id', sub.id));
  return (await getSubscriptionById(sub.id))!;
}

export async function markSubscriptionPaymentFailed(sub: Subscription, status: SubscriptionStatus, reason: string): Promise<Subscription> {
  check(await getSupabase().from('subscriptions').update({
    status,
    last_payment_failed_at: new Date().toISOString(),
    last_failure_reason: reason,
    updated_at: new Date().toISOString(),
  }).eq('id', sub.id));
  return (await getSubscriptionById(sub.id))!;
}

export async function updateSubscriptionAddress(subId: string, address: ShippingAddress): Promise<Subscription> {
  check(await getSupabase().from('subscriptions').update({
    customer_name: address.name.trim(),
    // The account phone stays; the address's phone becomes the receiver's phone
    shipping_phone: address.phone?.trim() || null,
    shipping_address_line1: address.address_line1.trim(),
    shipping_address_line2: address.address_line2?.trim() || null,
    shipping_city: address.city.trim(),
    shipping_state: address.state.trim(),
    shipping_postal_code: address.postal_code.trim(),
    updated_at: new Date().toISOString(),
  }).eq('id', subId));
  return (await getSubscriptionById(subId))!;
}

// "Skip next delivery" = paused on Razorpay until the day after the skipped charge, then resumed by the daily job.
export async function setSubscriptionSkip(subId: string, skippedChargeAt: string | null, resumeAt: string | null): Promise<Subscription> {
  check(await getSupabase().from('subscriptions').update({
    skipped_charge_at: skippedChargeAt,
    skip_resume_at: resumeAt,
    ...(resumeAt ? { status: 'paused' } : {}),
    updated_at: new Date().toISOString(),
  }).eq('id', subId));
  return (await getSubscriptionById(subId))!;
}

export async function getSubscriptionsDueToResume(now: Date): Promise<Subscription[]> {
  return check(
    await getSupabase().from('subscriptions').select(SUB_WITH_PLAN).not('skip_resume_at', 'is', null).lte('skip_resume_at', now.toISOString())
  ) as Subscription[];
}

export async function setSubscriptionFlags(subId: string, fields: Partial<Pick<Subscription, 'status' | 'cancel_at_cycle_end'>>): Promise<Subscription> {
  check(await getSupabase().from('subscriptions').update({ ...fields, updated_at: new Date().toISOString() }).eq('id', subId));
  return (await getSubscriptionById(subId))!;
}

// One paid order per successful charge. Keyed on the Razorpay payment id, so the checkout
// callback and webhook retries for the same charge always resolve to the same order.
export async function createSubscriptionCycleOrder(
  sub: Subscription,
  razorpayPaymentId: string,
  amountPaise?: number
): Promise<{ order: Order; created: boolean }> {
  const existing = await getOrderByRazorpayPaymentId(razorpayPaymentId);
  if (existing) return { order: existing, created: false };

  const sb = getSupabase();
  // A plan change chosen in the account takes effect from this box
  const pendingPlanId = (sub as any).pending_plan_id as string | null;
  const plan = (pendingPlanId && (await getPlanById(pendingPlanId))) || sub.plan || (await getPlanById(sub.plan_id));
  if (!plan) throw new Error(`Plan ${sub.plan_id} not found`);
  // This box's packs: one per week of the box, from the next-box mix or the usual mix
  let mix = mixForNextBox(sub, plan);
  let variants = check(
    await sb.from('product_variants').select('*, product:products(id, name, image_url)').in('id', [...new Set([...mix, plan.variant_id])])
  ) as any[];
  // The customer is already charged: if a chosen pack was removed or switched off, send the plan's default pack instead
  const known = new Set(variants.filter((v) => v.is_active || v.id === plan.variant_id).map((v) => v.id));
  mix = mix.map((v) => (known.has(v) ? v : plan.variant_id));
  const counts = new Map<string, number>();
  for (const v of mix) counts.set(v, (counts.get(v) || 0) + 1);
  variants = variants.filter((v) => counts.has(v.id));
  const boxNote = mix.map((v, i) => `Wk ${i + 1}: ${packByVariant(v)?.name || v}`).join(' · ');

  const total = amountPaise || cycleTotalPaise(plan);
  const now = new Date().toISOString();
  const orderId = newId('ord');
  const unitPrice = Math.round(plan.price_paise / plan.packs_per_cycle);

  const orderRow = {
    id: orderId,
    order_reference: generateOrderReference(),
    customer_id: sub.customer_id,
    customer_name: sub.customer_name,
    customer_email: sub.customer_email,
    customer_phone: sub.customer_phone,
    shipping_address_line1: sub.shipping_address_line1,
    shipping_address_line2: sub.shipping_address_line2,
    shipping_city: sub.shipping_city,
    shipping_state: sub.shipping_state,
    shipping_postal_code: sub.shipping_postal_code,
    shipping_country: sub.shipping_country,
    shipping_phone: sub.shipping_phone || null,
    subtotal_paise: plan.price_paise,
    discount_paise: 0,
    tax_paise: 0,
    shipping_paise: total - plan.price_paise,
    total_paise: total,
    currency: 'INR',
    payment_status: 'pending',
    fulfilment_status: 'pending',
    razorpay_order_id: null,
    razorpay_payment_id: razorpayPaymentId,
    // paid_count is synced from Razorpay before this runs, so it already includes this charge
    notes: `${plan.name} — cycle ${Math.max(sub.paid_count, 1)} — ${boxNote}`,
    stock_restored: false,
    order_type: 'subscription',
    subscription_id: sub.id,
    created_at: now,
    updated_at: now,
  };
  // Same price whatever the mix: the plan price is split evenly across the packs
  const itemRows = variants.map((variant) => {
    const qty = counts.get(variant.id) || 0;
    return {
      id: newId('item'),
      order_id: orderId,
      product_id: variant.product_id,
      variant_id: variant.id,
      product_name: variant.product.name,
      variant_name: variant.name,
      sku: variant.sku,
      quantity: qty,
      unit_price_paise: unitPrice,
      total_price_paise: unitPrice * qty,
      image_url: variant.product.image_url,
      created_at: now,
    };
  });
  // Rounding: make the lines add up to the plan price exactly
  const diff = plan.price_paise - itemRows.reduce((s, r) => s + r.total_price_paise, 0);
  if (diff && itemRows.length) itemRows[0].total_price_paise += diff;

  const reserved = await sb.rpc('create_order_with_reservation', { p_order: orderRow, p_items: itemRows });
  if (reserved.error) {
    if (/duplicate key/i.test(reserved.error.message)) {
      const raced = await getOrderByRazorpayPaymentId(razorpayPaymentId);
      if (raced) return { order: raced, created: false };
    }
    // The customer has already been charged, so never drop the order: save it without
    // reserving stock and flag it for the team to source the packs.
    console.error('[SUBSCRIPTION ORDER] stock reservation failed, saving flagged order:', reserved.error.message);
    check(await sb.from('orders').insert({ ...orderRow, notes: `${orderRow.notes} — STOCK SHORTFALL: ${reserved.error.message}` }));
    check(await sb.from('order_items').insert(itemRows));
  }

  // The one-off mix and any plan change have now been used
  const after: Record<string, any> = { next_box_mix: null, updated_at: new Date().toISOString() };
  if (pendingPlanId && plan.id === pendingPlanId) {
    after.plan_id = plan.id;
    after.pending_plan_id = null;
    after.box_mix = normaliseMix((sub as any).box_mix, plan.packs_per_cycle, plan.variant_id);
  }
  await sb.from('subscriptions').update(after).eq('id', sub.id);

  const order = await markOrderPaid(orderId, razorpayPaymentId);
  return { order, created: true };
}

export async function getOrdersForSubscription(subId: string): Promise<Order[]> {
  const rows = check(
    await getSupabase().from('orders').select('id').eq('subscription_id', subId).order('created_at', { ascending: false })
  ) as any[];
  const orders = await Promise.all(rows.map((r) => getOrderById(r.id)));
  return orders.filter(Boolean) as Order[];
}

// ---- Six-pack catalogue and box mixes (product-page wireframe) ----

export interface SellablePack {
  variantId: string;
  productId: string;
  name: string;
  productName: string;
  sku: string;
  flavor: string;
  pricePaise: number;
  stock: number;
  imageUrl: string | null;
  gallery: string[];
}

/** Six-pack variants that can be bought now (active, product active, in stock) */
export async function getSellablePacks(): Promise<Record<string, SellablePack>> {
  const ids = PACKS.map((p) => p.variantId).filter(Boolean) as string[];
  const rows = check(
    await getSupabase()
      .from('product_variants')
      .select('id, product_id, name, sku, price_paise, stock_quantity, is_active, product:products(id, name, flavor, image_url, gallery_json, is_active)')
      .in('id', ids)
  ) as any[];
  const out: Record<string, SellablePack> = {};
  for (const v of rows) {
    if (!v.is_active || !v.product?.is_active || Number(v.stock_quantity) <= 0) continue;
    out[v.id] = {
      variantId: v.id,
      productId: v.product_id,
      name: v.name,
      productName: v.product?.name || '',
      sku: v.sku,
      flavor: v.product?.flavor || '',
      pricePaise: Number(v.price_paise),
      stock: Number(v.stock_quantity),
      imageUrl: v.product?.image_url || null,
      gallery: Array.isArray(v.product?.gallery_json) ? v.product.gallery_json.filter((x: any) => typeof x === 'string') : [],
    };
  }
  return out;
}

/** Validates a mix (one sellable six-pack per week) against a plan */
export async function validateMix(mix: unknown, plan: SubscriptionPlan): Promise<string[]> {
  if (!Array.isArray(mix) || mix.length !== plan.packs_per_cycle) throw new Error(`Choose a pack for each of the ${plan.packs_per_cycle} weeks`);
  const sellable = await getSellablePacks();
  for (const v of mix) {
    if (typeof v !== 'string' || !packByVariant(v)) throw new Error('Unknown pack');
    if (!sellable[v]) throw new Error(`${packByVariant(v)!.name} is not available yet`);
  }
  return mix as string[];
}

/** The packs for the next box: one-off mix first, then the usual mix, then the plan's default pack */
export function mixForNextBox(sub: Subscription, plan: SubscriptionPlan): string[] {
  return normaliseMix((sub as any).next_box_mix || (sub as any).box_mix, plan.packs_per_cycle, plan.variant_id);
}

export async function setBoxMix(subId: string, mix: string[], scope: 'next' | 'all'): Promise<Subscription> {
  const fields =
    scope === 'next'
      ? { next_box_mix: mix, updated_at: new Date().toISOString() }
      : { box_mix: mix, next_box_mix: null, updated_at: new Date().toISOString() };
  check(await getSupabase().from('subscriptions').update(fields).eq('id', subId));
  return (await getSubscriptionById(subId))!;
}

export async function setPendingPlan(subId: string, planId: string | null): Promise<Subscription> {
  check(await getSupabase().from('subscriptions').update({ pending_plan_id: planId, updated_at: new Date().toISOString() }).eq('id', subId));
  return (await getSubscriptionById(subId))!;
}

// ---- New mandate: change plan or payment method from the next box ----
// The payment provider can't switch a card mandate to another plan, so a new subscription is
// authorised now and starts on the old one's next charge date; the old one then stops.

export async function createReplacementSubscription(old: Subscription, plan: SubscriptionPlan): Promise<{ subscription: Subscription; isSimulator: boolean }> {
  if (!old.next_charge_at) throw new Error('Your next box date isn’t known yet. Please try again after your first box.');
  const startAt = Math.floor(new Date(old.next_charge_at).getTime() / 1000);
  if (startAt * 1000 - Date.now() < 48 * 60 * 60 * 1000) {
    throw new Error('Your next box is less than 48 hours away. You can make this change once it has been charged.');
  }
  const razorpayPlanId = await ensureRazorpayPlan(plan);
  const id = newId('sub');
  const now = new Date().toISOString();
  const usual = normaliseMix(old.box_mix, plan.packs_per_cycle, plan.variant_id);
  check(await getSupabase().from('subscriptions').insert({
    id,
    customer_id: old.customer_id,
    plan_id: plan.id,
    status: 'created',
    customer_name: old.customer_name,
    customer_email: old.customer_email,
    customer_phone: old.customer_phone,
    shipping_address_line1: old.shipping_address_line1,
    shipping_address_line2: old.shipping_address_line2,
    shipping_city: old.shipping_city,
    shipping_state: old.shipping_state,
    shipping_postal_code: old.shipping_postal_code,
    shipping_country: old.shipping_country,
    shipping_phone: old.shipping_phone || null,
    box_mix: usual,
    next_box_mix: old.next_box_mix && plan.id === old.plan_id ? old.next_box_mix : null,
    replaces_subscription_id: old.id,
    created_at: now,
    updated_at: now,
  }));
  const rz = await createRazorpaySubscription({
    planId: razorpayPlanId,
    totalCount: plan.total_cycles,
    startAt,
    notes: { internal_subscription_id: id, customer_id: old.customer_id || '', plan: plan.name, replaces: old.id },
  });
  check(await getSupabase().from('subscriptions').update({ razorpay_subscription_id: rz.id }).eq('id', id));
  return { subscription: (await getSubscriptionById(id))!, isSimulator: rz.isSimulator };
}

/**
 * A replacement mandate has been authorised: stop the old subscription now (its paid boxes still ship).
 * Called from the browser confirmation and from the provider's "authenticated" webhook, whichever comes first.
 */
export async function finishReplacement(next: Subscription): Promise<void> {
  if (!next.replaces_subscription_id) return;
  const old = await getSubscriptionById(next.replaces_subscription_id);
  if (!old || ['cancelled', 'completed', 'expired'].includes(old.status)) return;
  if (old.razorpay_subscription_id) await cancelRazorpaySubscription(old.razorpay_subscription_id, false);
  if (old.skip_resume_at) await setSubscriptionSkip(old.id, null, null);
  await setSubscriptionFlags(old.id, { status: 'cancelled', cancel_at_cycle_end: false });
  console.log(`[SUBSCRIPTION REPLACED] ${old.id} → ${next.id}`);
}
