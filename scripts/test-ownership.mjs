// Ownership tests: signed in as customer A, every attempt to read or change customer B's
// orders, invoices, addresses or subscriptions must be refused. Also checks signed-out access.
//
// Run against a DEVELOPMENT server and database only (it sends real requests):
//   node --env-file=.env.local scripts/test-ownership.mjs http://localhost:3000
// Exit code 0 = all passed.

import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const BASE = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const SECRET = process.env.CUSTOMER_SESSION_SECRET || process.env.ADMIN_SESSION_SECRET || 'dev_customer_session_secret_min_32_chars!';
const sb = createClient(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const token = (id) => {
  const payload = `${id}.${Math.floor(Date.now() / 1000) + 30 * 86400}`;
  return `${payload}.${crypto.createHmac('sha256', SECRET).update(payload).digest('hex')}`;
};

// Two different customers that each have at least one order
const { data: orders } = await sb.from('orders').select('id, order_reference, customer_id, customer_email').not('customer_id', 'is', null).order('created_at');
const byCustomer = new Map();
for (const o of orders || []) if (!byCustomer.has(o.customer_id)) byCustomer.set(o.customer_id, o);
const [a, b] = [...byCustomer.values()];
if (!a || !b) {
  console.error('Need two customers with orders in this database.');
  process.exit(2);
}
// Customer A must not share B's email (orders also match by email)
const { data: addrB } = await sb.from('customer_addresses').select('id').eq('customer_id', b.customer_id).limit(1);
const { data: subB } = await sb.from('subscriptions').select('id').eq('customer_id', b.customer_id).limit(1);

const A = `retu_customer_session=${token(a.customer_id)}`;
let failed = 0;
const check = async (name, method, path, { cookie = A, body, expect }) => {
  const res = await fetch(BASE + path, {
    method,
    redirect: 'manual',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const ok = expect.includes(res.status);
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${res.status}  ${name}`);
};

console.log(`A = ${a.customer_id}, B = ${b.customer_id}\n`);
await check("A reads B's order (API)", 'GET', `/api/orders/${b.order_reference}`, { expect: [404] });
await check("A opens B's order confirmation page", 'GET', `/store/order-confirmation/${b.order_reference}`, { expect: [404] });
await check("A downloads B's invoice", 'GET', `/api/invoices/${b.id}`, { expect: [404] });
await check("A cancels B's order", 'POST', `/api/customer/orders/${b.id}/cancel`, { body: { reason: 'ownership test' }, expect: [403, 404] });
await check("A changes B's order address", 'POST', `/api/customer/orders/${b.id}/address`, { body: { addressId: 'none' }, expect: [403, 404] });
if (addrB?.[0]) {
  await check("A edits B's saved address", 'PATCH', `/api/customer/addresses/${addrB[0].id}`, { body: { label: 'x' }, expect: [400, 403, 404] });
}
if (subB?.[0]) {
  await check("A acts on B's subscription", 'POST', '/api/customer/subscriptions', { body: { subscriptionId: subB[0].id, action: 'noop' }, expect: [403, 404] });
  await check("A replaces B's subscription", 'POST', '/api/customer/subscriptions/replace', { body: { subscriptionId: subB[0].id }, expect: [403, 404] });
}
// A's own lists never include B's data
const own = await fetch(BASE + '/api/customer/orders', { headers: { Cookie: A } }).then((r) => r.json());
const leak = (own.orders || []).some((o) => o.customer_id === b.customer_id);
if (leak) failed++;
console.log(`${leak ? 'FAIL' : 'PASS'}  —    A's order list has none of B's orders`);
// Signed out
await check('Signed out: order API', 'GET', `/api/orders/${b.order_reference}`, { cookie: null, expect: [404] });
await check('Signed out: order page sends to sign-in', 'GET', `/store/order-confirmation/${b.order_reference}`, { cookie: null, expect: [303, 307, 308] });
await check('Signed out: invoice', 'GET', `/api/invoices/${b.id}`, { cookie: null, expect: [404] });
await check('Signed out: subscriptions', 'GET', '/api/customer/subscriptions', { cookie: null, expect: [401] });
await check('Signed out: admin analytics', 'GET', '/api/admin/analytics', { cookie: null, expect: [401] });
await check('Customer cookie on admin API', 'GET', '/api/admin/orders', { expect: [401] });

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll ownership checks passed');
process.exit(failed ? 1 : 0);
