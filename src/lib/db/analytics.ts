import { isActiveSub, hasNextBox } from '@/lib/subscriptionRules';
import { getSupabase } from './supabase';
import { PACKS, FLAVOURS, Flavour, normaliseMix } from '@/lib/packs';

// Which six-pack a product is (older 12/24-shot variants count as 2/4 six-packs of the same pack)
const PACK_OF_PRODUCT: Record<string, string> = {
  prod_duo_03: 'lychee-mango',
  prod_duo_lj_05: 'lychee-jeera',
  prod_duo_mj_06: 'mango-jeera',
  prod_lychee_02: 'lychee',
  prod_mango_01: 'mango',
  prod_jeera_04: 'jeera',
};
const binom = (n: number, k: number) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return Math.round(r); };

// Admin analytics, computed from real rows only (orders, order_items, customers,
// subscriptions, products, variants, stock batches). Nothing is estimated or invented.
// Days are bucketed in India time (UTC+5:30).

const IST_MS = 330 * 60 * 1000;
const DAY_MS = 86400000;
export const ANALYTICS_DAYS = 180;

const istDayKey = (iso: string) => new Date(new Date(iso).getTime() + IST_MS).toISOString().slice(0, 10);
const istParts = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + IST_MS);
  return { weekday: (d.getUTCDay() + 6) % 7, hour: d.getUTCHours() }; // Mon=0
};

async function all<T = any>(build: () => any): Promise<T[]> {
  const { data, error } = await build();
  if (error) throw new Error(error.message);
  return (data || []) as T[];
}

export interface DayPoint {
  date: string;
  revenue: number; // paise, paid orders
  subscriptionRevenue: number;
  oneTimeRevenue: number;
  orders: number; // paid orders
  allOrders: number; // every order created that day
  byFulfilment: Record<string, number>;
  newCustomers: number; // customers whose first paid order was this day
  returningOrders: number; // paid orders from customers who had ordered before
  activeSubscriptions: number;
}

export async function getAdminAnalytics() {
  const sb = getSupabase();
  const [orders, items, products, variants, customers, subs, batches] = await Promise.all([
    all(() =>
      sb
        .from('orders')
        .select('id, created_at, total_paise, payment_status, fulfilment_status, order_type, customer_id, customer_email, shipping_city, shipping_state, shipping_postal_code')
        .order('created_at', { ascending: true })
        .limit(10000)
    ),
    all(() => sb.from('order_items').select('order_id, product_id, variant_id, product_name, variant_name, quantity, total_price_paise').limit(20000)),
    all(() => sb.from('products').select('id, name, image_url, flavor, is_active')),
    all(() => sb.from('product_variants').select('id, product_id, name, sku, stock_quantity, is_active, pack_size')),
    all(() => sb.from('customers').select('id, created_at').limit(20000)),
    all(() => sb.from('subscriptions').select('id, status, cancel_at_cycle_end, created_at, cancelled_at, next_charge_at, box_mix, next_box_mix, plan:subscription_plans(name, price_paise, shipping_paise, interval_weeks, packs_per_cycle, variant_id)').neq('status', 'created')),
    all(() => sb.from('stock_batches').select('variant_id, quantity_remaining, best_before, is_active')).catch(() => [] as any[]),
  ]);

  // ---- Daily series ----
  const today = istDayKey(new Date().toISOString());
  const start = new Date(new Date(today + 'T00:00:00Z').getTime() - (ANALYTICS_DAYS - 1) * DAY_MS);
  const days: DayPoint[] = [];
  const idx = new Map<string, number>();
  for (let i = 0; i < ANALYTICS_DAYS; i++) {
    const date = new Date(start.getTime() + i * DAY_MS).toISOString().slice(0, 10);
    idx.set(date, i);
    days.push({ date, revenue: 0, subscriptionRevenue: 0, oneTimeRevenue: 0, orders: 0, allOrders: 0, byFulfilment: {}, newCustomers: 0, returningOrders: 0, activeSubscriptions: 0 });
  }

  const paid = orders.filter((o) => o.payment_status === 'paid');
  const seenCustomer = new Map<string, string>(); // key -> first paid day
  const ordersPerCustomer = new Map<string, number>();
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0));

  for (const o of orders) {
    const i = idx.get(istDayKey(o.created_at));
    if (i !== undefined) days[i].allOrders++;
  }
  for (const o of paid) {
    const key = o.customer_id || (o.customer_email || '').toLowerCase();
    const day = istDayKey(o.created_at);
    const i = idx.get(day);
    const amt = Number(o.total_paise) || 0;
    const isSub = o.order_type === 'subscription';
    const isReturning = seenCustomer.has(key);
    if (!isReturning) seenCustomer.set(key, day);
    ordersPerCustomer.set(key, (ordersPerCustomer.get(key) || 0) + 1);
    const { weekday, hour } = istParts(o.created_at);
    heat[weekday][hour]++;
    if (i === undefined) continue;
    const d = days[i];
    d.revenue += amt;
    d.orders++;
    if (isSub) d.subscriptionRevenue += amt;
    else d.oneTimeRevenue += amt;
    d.byFulfilment[o.fulfilment_status] = (d.byFulfilment[o.fulfilment_status] || 0) + 1;
    if (isReturning) d.returningOrders++;
    else d.newCustomers++;
  }

  // Active subscriptions per day: started on/before that day and not cancelled by then
  const liveNow = ['authenticated', 'active', 'pending', 'halted', 'paused'];
  for (const d of days) {
    const end = new Date(d.date + 'T23:59:59Z').getTime() - IST_MS;
    d.activeSubscriptions = subs.filter((s) => {
      const c = new Date(s.created_at).getTime();
      const x = s.cancelled_at ? new Date(s.cancelled_at).getTime() : Infinity;
      return c <= end && x > end && (s.cancelled_at || liveNow.includes(s.status) || s.status === 'completed');
    }).length;
  }

  // ---- Distributions ----
  const fulfilment: Record<string, number> = {};
  for (const o of paid) fulfilment[o.fulfilment_status] = (fulfilment[o.fulfilment_status] || 0) + 1;
  const payment: Record<string, number> = {};
  for (const o of orders) payment[o.payment_status] = (payment[o.payment_status] || 0) + 1;

  const repeat = { '1': 0, '2': 0, '3': 0, '4+': 0 } as Record<string, number>;
  for (const n of ordersPerCustomer.values()) repeat[n >= 4 ? '4+' : String(n)]++;

  // ---- Products ----
  const paidIds = new Set(paid.map((o) => o.id));
  const orderDay = new Map(paid.map((o) => [o.id, istDayKey(o.created_at)]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const last30Start = ANALYTICS_DAYS - 30;
  const prod = new Map<string, { id: string; name: string; image_url: string | null; revenue: number; units: number; spark: number[]; variants: Map<string, { name: string; revenue: number; units: number }> }>();
  for (const it of items) {
    if (!paidIds.has(it.order_id)) continue;
    const p = productMap.get(it.product_id);
    let row = prod.get(it.product_id);
    if (!row) {
      row = { id: it.product_id, name: p?.name || it.product_name, image_url: p?.image_url || null, revenue: 0, units: 0, spark: Array(30).fill(0), variants: new Map() };
      prod.set(it.product_id, row);
    }
    const rev = Number(it.total_price_paise) || 0;
    const qty = Number(it.quantity) || 0;
    row.revenue += rev;
    row.units += qty;
    const di = idx.get(orderDay.get(it.order_id) || '');
    if (di !== undefined && di >= last30Start) row.spark[di - last30Start] += qty;
    const v = row.variants.get(it.variant_id) || { name: it.variant_name, revenue: 0, units: 0 };
    v.revenue += rev;
    v.units += qty;
    row.variants.set(it.variant_id, v);
  }
  const productRanking = [...prod.values()]
    .map((p) => ({ ...p, variants: [...p.variants.values()].sort((a, b) => b.revenue - a.revenue) }))
    .sort((a, b) => b.revenue - a.revenue);

  // ---- Boxes: every paid box by its exact mix of six-packs ----
  const variantById = new Map(variants.map((v) => [v.id, v]));
  const packName = (k: string) => PACKS.find((p) => p.key === k)?.name || k;
  const itemsByOrder = new Map<string, any[]>();
  for (const it of items) {
    if (!paidIds.has(it.order_id)) continue;
    const arr = itemsByOrder.get(it.order_id) || [];
    arr.push(it);
    itemsByOrder.set(it.order_id, arr);
  }
  const packDemand: Record<string, { packs: number; boxes: number; last30: number }> = Object.fromEntries(PACKS.map((p) => [p.key, { packs: 0, boxes: 0, last30: 0 }]));
  const shots: Record<Flavour, number> = { lychee: 0, mango: 0, jeera: 0 };
  const mixMap = new Map<string, { key: string; label: string; size: number; boxes: number; revenue: number; byType: Record<string, number>; last: string }>();
  const sizeCount: Record<string, number> = {};
  const cutoff30 = Date.now() - 30 * DAY_MS;
  for (const o of paid) {
    const its = itemsByOrder.get(o.id) || [];
    const counts: Record<string, number> = {};
    for (const it of its) {
      const v: any = variantById.get(it.variant_id);
      const key = PACK_OF_PRODUCT[it.product_id] || PACK_OF_PRODUCT[v?.product_id] || null;
      if (!key) continue;
      const six = (Number(it.quantity) || 0) * Math.max(1, Math.round((Number(v?.pack_size) || 6) / 6));
      counts[key] = (counts[key] || 0) + six;
    }
    const size = Object.values(counts).reduce((a, b) => a + b, 0);
    if (!size) continue;
    const ordered = PACKS.filter((p) => counts[p.key]).map((p) => p.key);
    const mixKey = ordered.map((k) => `${k}:${counts[k]}`).join('|');
    const label = ordered.map((k) => `${counts[k]}× ${packName(k)}`).join(' + ');
    const type = o.order_type === 'subscription' ? `${size}-pack subscription` : o.order_type === 'trial' ? 'Introductory' : 'One-time';
    const m = mixMap.get(mixKey) || { key: mixKey, label, size, boxes: 0, revenue: 0, byType: {} as Record<string, number>, last: o.created_at };
    m.boxes++;
    m.revenue += Number(o.total_paise) || 0;
    m.byType[type] = (m.byType[type] || 0) + 1;
    if (o.created_at > m.last) m.last = o.created_at;
    mixMap.set(mixKey, m);
    sizeCount[size] = (sizeCount[size] || 0) + 1;
    const recent = new Date(o.created_at).getTime() >= cutoff30;
    for (const k of ordered) {
      packDemand[k].packs += counts[k];
      packDemand[k].boxes++;
      if (recent) packDemand[k].last30 += counts[k];
      for (const f of PACKS.find((p) => p.key === k)!.shots) shots[f] += counts[k];
    }
  }
  const nPacks = PACKS.length;
  const sellableNow = variants.filter((v) => v.is_active && Number(v.stock_quantity) > 0 && PACKS.some((p) => p.variantId === v.id)).length;
  const sizes = [1, 2, 4];
  const possible = sizes.map((k) => ({ size: k, all: binom(nPacks + k - 1, k), withPacksOnSale: sellableNow ? binom(sellableNow + k - 1, k) : 0, seen: [...mixMap.values()].filter((m) => m.size === k).length }));

  // Boxes coming up: the next box of every live subscription, from its mix
  const upcoming: Record<string, number> = Object.fromEntries(PACKS.map((p) => [p.key, 0]));
  const upcomingMixes = new Map<string, number>();
  let upcomingBoxes = 0;
  for (const s of subs) {
    if (!hasNextBox(s) || !s.plan) continue;
    const mix = normaliseMix(s.next_box_mix || s.box_mix, Number(s.plan.packs_per_cycle) || 2, s.plan.variant_id);
    const c: Record<string, number> = {};
    for (const vid of mix) {
      const k = PACKS.find((p) => p.variantId === vid)?.key || PACK_OF_PRODUCT[variantById.get(vid)?.product_id] || 'lychee-mango';
      c[k] = (c[k] || 0) + 1;
      upcoming[k] = (upcoming[k] || 0) + 1;
    }
    const label = PACKS.filter((p) => c[p.key]).map((p) => `${c[p.key]}× ${p.name}`).join(' + ');
    upcomingMixes.set(label, (upcomingMixes.get(label) || 0) + 1);
    upcomingBoxes++;
  }

  const boxes = {
    mixes: [...mixMap.values()].sort((a, b) => b.boxes - a.boxes),
    sizes: Object.entries(sizeCount).map(([size, n]) => ({ size: Number(size), boxes: n })).sort((a, b) => a.size - b.size),
    possible,
    packs: PACKS.map((p) => ({
      key: p.key,
      name: p.name,
      shots: p.shots,
      onSale: !!p.variantId && variants.some((v) => v.id === p.variantId && v.is_active && Number(v.stock_quantity) > 0),
      ...packDemand[p.key],
    })),
    shots: (Object.keys(shots) as Flavour[]).map((f) => ({ flavour: f, name: FLAVOURS[f].name, color: FLAVOURS[f].color, shots: shots[f] })),
    upcoming: {
      boxes: upcomingBoxes,
      packs: PACKS.map((p) => ({ key: p.key, name: p.name, packs: upcoming[p.key] || 0 })),
      mixes: [...upcomingMixes.entries()].map(([label, n]) => ({ label, boxes: n })).sort((a, b) => b.boxes - a.boxes),
    },
  };

  // ---- Geography (paid orders) ----
  const cityCount = new Map<string, { label: string; orders: number; revenue: number }>();
  const pinCount = new Map<string, { label: string; orders: number }>();
  for (const o of paid) {
    const c = [o.shipping_city, o.shipping_state].filter(Boolean).join(', ') || 'Unknown';
    const r = cityCount.get(c) || { label: c, orders: 0, revenue: 0 };
    r.orders++;
    r.revenue += Number(o.total_paise) || 0;
    cityCount.set(c, r);
    if (o.shipping_postal_code) {
      const pr = pinCount.get(o.shipping_postal_code) || { label: o.shipping_postal_code, orders: 0 };
      pr.orders++;
      pinCount.set(o.shipping_postal_code, pr);
    }
  }

  // ---- Subscriptions ----
  const subStatus: Record<string, number> = {};
  let recurring4w = 0;
  let activeNow = 0;
  for (const s of subs) {
    subStatus[s.status] = (subStatus[s.status] || 0) + 1;
    if (isActiveSub(s)) activeNow++;
    // Revenue that will actually recur: same rule as the boxes to prepare
    if (hasNextBox(s) && s.plan) {
      const cycle = (Number(s.plan.price_paise) || 0) + (Number(s.plan.shipping_paise) || 0);
      recurring4w += Math.round((cycle * 4) / (Number(s.plan.interval_weeks) || 4));
    }
  }

  // ---- Customers ----
  const signupsByDay = Array(ANALYTICS_DAYS).fill(0);
  let customersBefore = 0;
  for (const c of customers) {
    const i = idx.get(istDayKey(c.created_at));
    if (i !== undefined) signupsByDay[i]++;
    else if (new Date(c.created_at) < start) customersBefore++;
  }

  // ---- Inventory ----
  const soon = Date.now() + 14 * DAY_MS;
  const batchByVariant = new Map<string, { remaining: number; expiringSoon: number }>();
  for (const b of batches) {
    if (!b.is_active) continue;
    const r = batchByVariant.get(b.variant_id) || { remaining: 0, expiringSoon: 0 };
    r.remaining += Number(b.quantity_remaining) || 0;
    if (b.best_before && new Date(b.best_before).getTime() < soon && Number(b.quantity_remaining) > 0) r.expiringSoon += Number(b.quantity_remaining);
    batchByVariant.set(b.variant_id, r);
  }
  const inventory = variants
    .filter((v) => v.is_active)
    .map((v) => ({
      id: v.id,
      product: productMap.get(v.product_id)?.name || '',
      image_url: productMap.get(v.product_id)?.image_url || null,
      variant: v.name,
      sku: v.sku,
      stock: Number(v.stock_quantity) || 0,
      expiringSoon: batchByVariant.get(v.id)?.expiringSoon || 0,
    }))
    .sort((a, b) => a.stock - b.stock);

  return {
    generatedAt: new Date().toISOString(),
    days,
    totals: {
      revenuePaise: paid.reduce((s, o) => s + (Number(o.total_paise) || 0), 0),
      paidOrders: paid.length,
      allOrders: orders.length,
      customers: customers.length,
      buyers: ordersPerCustomer.size,
      customersBeforeWindow: customersBefore,
    },
    signupsByDay,
    fulfilment,
    payment,
    repeat,
    heatmap: heat,
    products: productRanking.slice(0, 8),
    cities: [...cityCount.values()].sort((a, b) => b.orders - a.orders).slice(0, 8),
    pincodes: [...pinCount.values()].sort((a, b) => b.orders - a.orders).slice(0, 8),
    subscriptions: { status: subStatus, activeNow, recurring4wPaise: recurring4w, total: subs.length },
    inventory,
    boxes,
  };
}

export type AdminAnalytics = Awaited<ReturnType<typeof getAdminAnalytics>>;
