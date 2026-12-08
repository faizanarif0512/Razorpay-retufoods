import { NextRequest, NextResponse } from 'next/server';
import { getOrderByReference, getInvoiceByOrderId } from '@/lib/db/service';
import { canAccessOrder } from '@/lib/auth/customer';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ orderReference: string }> }
) {
  try {
    const { orderReference } = await params;
    if (!orderReference) {
      return NextResponse.json({ success: false, error: 'Order reference required' }, { status: 400 });
    }

    const order = await getOrderByReference(orderReference);
    // Same answer for "not yours" and "doesn't exist", so references can't be probed
    if (!order || !(await canAccessOrder(req, order))) {
      return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404 });
    }

    const invoice = await getInvoiceByOrderId(order.id);

    return NextResponse.json({
      success: true,
      order,
      invoice,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: 'Could not load the order' }, { status: 500 });
  }
}
