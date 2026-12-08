import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromRequest } from '@/lib/auth/admin';
import { getSupabase } from '@/lib/db/supabase';
import { buildXlsx, toCsv } from '@/lib/xlsx';

// Admin-only order export (CSV or Excel). Dates are India time, inclusive.
// Filters: from, to, payment, fulfilment, type, state, city, pincode, cancellation.

const IST_OFFSET = '+05:30';
const isDate = (s: string | null) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
const rupees = (paise: unknown) => Math.round(Number(paise) || 0) / 100;
const ist = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() + 330 * 60000).toISOString().replace('T', ' ').slice(0, 19) : '';

export async function GET(req: NextRequest) {
  if (!getAdminFromRequest(req)) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const from = q.get('from');
  const to = q.get('to');
  if (!isDate(from) || !isDate(to) || from! > to!) {
    return NextResponse.json({ success: false, error: 'Choose a valid From and To date' }, { status: 400 });
  }
  const format = q.get('format') === 'csv' ? 'csv' : 'xlsx';

  try {
    const sb = getSupabase();
    let query = sb
      .from('orders')
      .select('*, order_items(product_name, variant_name, quantity, unit_price_paise, total_price_paise)')
      .gte('created_at', `${from}T00:00:00${IST_OFFSET}`)
      .lte('created_at', `${to}T23:59:59.999${IST_OFFSET}`)
      .order('created_at', { ascending: true })
      .limit(20000);
    const eq = (param: string, column: string) => {
      const v = q.get(param);
      if (v && v !== 'all') query = query.eq(column, v);
    };
    eq('payment', 'payment_status');
    eq('fulfilment', 'fulfilment_status');
    eq('type', 'order_type');
    const state = q.get('state');
    if (state && state !== 'all') query = query.ilike('shipping_state', state);
    const city = q.get('city')?.trim();
    if (city) query = query.ilike('shipping_city', `%${city.replace(/[%_]/g, '')}%`);
    const pin = q.get('pincode')?.trim();
    if (pin) query = query.like('shipping_postal_code', `${pin.replace(/\D/g, '')}%`);
    const canc = q.get('cancellation');
    if (canc === 'any') query = query.not('cancellation_status', 'is', null);
    else if (canc && canc !== 'all') query = query.eq('cancellation_status', canc);

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    const orders = (data || []) as any[];

    const header = [
      'Order ref', 'Order date (IST)', 'Order type', 'Payment status', 'Fulfilment status', 'Cancellation',
      'Customer name', 'Email', 'Phone', 'Receiver phone', 'Address line 1', 'Address line 2', 'City', 'State', 'PIN code', 'Country',
      'Items', 'Units', 'Subtotal (₹)', 'Discount (₹)', 'Tax (₹)', 'Shipping (₹)', 'Total (₹)',
      'Razorpay order ID', 'Razorpay payment ID', 'Courier', 'Tracking no.', 'Subscription ID', 'Notes',
    ];
    const orderRows = orders.map((o) => {
      const items = (o.order_items || []) as any[];
      return [
        o.order_reference, ist(o.created_at), o.order_type, o.payment_status, o.fulfilment_status, o.cancellation_status || '',
        o.customer_name, o.customer_email, o.customer_phone, o.shipping_phone || '', o.shipping_address_line1, o.shipping_address_line2 || '',
        o.shipping_city, o.shipping_state, o.shipping_postal_code, o.shipping_country,
        items.map((i) => `${i.product_name}${i.variant_name ? ` (${i.variant_name})` : ''} x${i.quantity}`).join('; '),
        items.reduce((s, i) => s + (Number(i.quantity) || 0), 0),
        rupees(o.subtotal_paise), rupees(o.discount_paise), rupees(o.tax_paise), rupees(o.shipping_paise), rupees(o.total_paise),
        o.razorpay_order_id || '', o.razorpay_payment_id || '', o.tracking_carrier || '', o.tracking_number || '', o.subscription_id || '', o.notes || '',
      ];
    });

    const stamp = `${from}_to_${to}`;
    if (format === 'csv') {
      return new NextResponse(toCsv([header, ...orderRows]), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="retu-orders_${stamp}.csv"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    // Excel: orders, one row per item, and breakdowns
    const itemRows = orders.flatMap((o) =>
      ((o.order_items || []) as any[]).map((i) => [
        o.order_reference, ist(o.created_at), o.payment_status, o.fulfilment_status, o.customer_name,
        o.shipping_city, o.shipping_state, o.shipping_postal_code,
        i.product_name, i.variant_name || '', Number(i.quantity) || 0, rupees(i.unit_price_paise), rupees(i.total_price_paise),
      ])
    );
    const group = (key: (o: any) => string) => {
      const m = new Map<string, { orders: number; paid: number; revenue: number }>();
      for (const o of orders) {
        const k = key(o) || 'Unknown';
        const r = m.get(k) || { orders: 0, paid: 0, revenue: 0 };
        r.orders++;
        if (o.payment_status === 'paid') {
          r.paid++;
          r.revenue += Number(o.total_paise) || 0;
        }
        m.set(k, r);
      }
      return [...m.entries()].sort((a, b) => b[1].orders - a[1].orders).map(([k, r]) => [k, r.orders, r.paid, rupees(r.revenue)]);
    };
    const gh = (label: string) => [label, 'Orders', 'Paid orders', 'Paid revenue (₹)'];
    const productMap = new Map<string, { units: number; revenue: number }>();
    for (const o of orders) {
      if (o.payment_status !== 'paid') continue;
      for (const i of (o.order_items || []) as any[]) {
        const k = `${i.product_name}${i.variant_name ? ` (${i.variant_name})` : ''}`;
        const r = productMap.get(k) || { units: 0, revenue: 0 };
        r.units += Number(i.quantity) || 0;
        r.revenue += Number(i.total_price_paise) || 0;
        productMap.set(k, r);
      }
    }

    const xlsx = buildXlsx([
      { name: 'Orders', rows: [header, ...orderRows] },
      { name: 'Items', rows: [['Order ref', 'Order date (IST)', 'Payment status', 'Fulfilment status', 'Customer', 'City', 'State', 'PIN code', 'Product', 'Variant', 'Qty', 'Unit price (₹)', 'Line total (₹)'], ...itemRows] },
      { name: 'By state', rows: [gh('State'), ...group((o) => o.shipping_state)] },
      { name: 'By city', rows: [gh('City'), ...group((o) => [o.shipping_city, o.shipping_state].filter(Boolean).join(', '))] },
      { name: 'By PIN code', rows: [gh('PIN code'), ...group((o) => o.shipping_postal_code)] },
      { name: 'By status', rows: [gh('Payment / fulfilment'), ...group((o) => `${o.payment_status} / ${o.fulfilment_status}`)] },
      { name: 'By order type', rows: [gh('Order type'), ...group((o) => o.order_type)] },
      { name: 'By product', rows: [['Product', 'Units (paid)', 'Revenue (₹)'], ...[...productMap.entries()].sort((a, b) => b[1].revenue - a[1].revenue).map(([k, r]) => [k, r.units, rupees(r.revenue)])] },
    ]);
    return new NextResponse(new Uint8Array(xlsx), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="retu-orders_${stamp}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: any) {
    console.error('[ADMIN ORDER EXPORT ERROR]', err);
    return NextResponse.json({ success: false, error: 'Could not export orders' }, { status: 500 });
  }
}
