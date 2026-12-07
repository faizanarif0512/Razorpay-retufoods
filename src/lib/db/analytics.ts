import { getSupabase } from './supabase';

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
    all(() => sb.from('product_variants').select('id, product_id, name, sku, stock_quantity, is_active')),
    all(() => sb.from('customers').select('id, created_at').limit(20000)),
    all(() => sb.from('subscriptions').select('id, status, created_at, cancelled_at, plan:subscription_plans(name, price_paise, shipping_paise, interval_weeks)').neq('status', 'created')),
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
  for (const s of subs) {
    subStatus[s.status] = (subStatus[s.status] || 0) + 1;
    if (['active', 'authenticated'].includes(s.status) && s.plan) {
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
    subscriptions: { status: subStatus, recurring4wPaise: recurring4w, total: subs.length },
    inventory,
  };
}

export type AdminAnalytics = Awaited<ReturnType<typeof getAdminAnalytics>>;
