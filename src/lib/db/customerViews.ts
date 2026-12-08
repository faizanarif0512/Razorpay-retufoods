import { cachedActivePlans, cachedSellablePacks } from '@/lib/cache';
import { getSupabase } from '@/lib/db/supabase';
import { getOrdersByCustomerId } from '@/lib/db/service';
import { addressChangeRule } from '@/lib/db/addresses';
import { getSubscriptionsByCustomer, cycleTotalPaise } from '@/lib/db/subscriptions';
import { normaliseMix } from '@/lib/packs';

// Changes to the next box close 48 hours before it is charged and dispatched
export const EDIT_CUTOFF_MS = 48 * 60 * 60 * 1000;

/** What the account Orders page shows. Shared by the page (server render) and its API. */
export async function loadOrdersView(customerId: string) {
  const orders = await getOrdersByCustomerId(customerId);
  // Each order says whether its delivery address can still be changed, and until when
  return orders.map((o) => ({ ...o, address_change: addressChangeRule(o) }));
}

/** What the account Subscriptions page shows. Shared by the page (server render) and its API. */
export async function loadSubscriptionsView(customerId: string) {
  // Subscriptions, plans and packs load at the same time
  const [subs, plans, sellable] = await Promise.all([getSubscriptionsByCustomer(customerId), cachedActivePlans(), cachedSellablePacks()]);
  // Every subscription's boxes in one query (not one query per subscription)
  const boxRows = subs.length
    ? ((await getSupabase().from('orders').select('id, subscription_id, order_reference, total_paise, fulfilment_status, created_at').in('subscription_id', subs.map((s) => s.id)).order('created_at', { ascending: false })).data || [])
    : [];
  const boxesBySub = new Map<string, any[]>();
  for (const o of boxRows as any[]) boxesBySub.set(o.subscription_id, [...(boxesBySub.get(o.subscription_id) || []), o]);
  const subscriptions = subs.map((s: any) => ({
    ...s,
    cycle_total_paise: s.plan ? cycleTotalPaise(s.plan) : null,
    orders: (boxesBySub.get(s.id) || []).map((o) => ({
      id: o.id,
      order_reference: o.order_reference,
      total_paise: o.total_paise,
      fulfilment_status: o.fulfilment_status,
      created_at: o.created_at,
    })),
    box_mix: s.plan ? normaliseMix(s.box_mix, s.plan.packs_per_cycle, s.plan.variant_id) : s.box_mix,
    edit_until: s.next_charge_at ? new Date(new Date(s.next_charge_at).getTime() - EDIT_CUTOFF_MS).toISOString() : null,
  }));
  return {
    subscriptions,
    plans: plans.map((p) => ({ id: p.id, name: p.name, interval_weeks: p.interval_weeks, packs_per_cycle: p.packs_per_cycle, cycle_total_paise: cycleTotalPaise(p) })),
    sellable: Object.keys(sellable),
  };
}
