import { NextRequest, NextResponse, after } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminAccess';
import { getAllOrdersAdmin, updateOrderFulfilment, getOrderById } from '@/lib/db/service';
import { sendOrderFulfilmentEmail } from '@/lib/notifications/email';

export async function GET(req: NextRequest) {
  try {
    const guard = await requireAdmin(req, 'orders.view');
  if (guard instanceof NextResponse) return guard;

    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status') || undefined;
    const search = searchParams.get('search') || undefined;

    const orders = await getAllOrdersAdmin(status, search);
    return NextResponse.json({ success: true, orders });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const guard = await requireAdmin(req, 'orders.fulfil');
  if (guard instanceof NextResponse) return guard;

    const { orderId, fulfilment_status, carrier, tracking_number } = await req.json();

    if (!orderId || !fulfilment_status) {
      return NextResponse.json({ success: false, error: 'Order ID and fulfilment status required' }, { status: 400 });
    }

    await updateOrderFulfilment(orderId, fulfilment_status, carrier, tracking_number);

    // Fetch updated order and trigger transactional fulfilment email
    const order = await getOrderById(orderId);
    if (order && (fulfilment_status === 'shipped' || fulfilment_status === 'delivered')) {
      after(() => sendOrderFulfilmentEmail(order, fulfilment_status, carrier, tracking_number).catch(console.error));
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

