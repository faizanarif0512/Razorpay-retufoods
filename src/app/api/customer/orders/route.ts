import { publicError } from '@/lib/publicError';
import { NextRequest, NextResponse } from 'next/server';
import { getCustomerFromRequest } from '@/lib/auth/customer';
import { loadOrdersView } from '@/lib/db/customerViews';

export async function GET(req: NextRequest) {
  try {
    const customer = await getCustomerFromRequest(req);
    if (!customer) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    return NextResponse.json({
      success: true,
      orders: await loadOrdersView(customer.id),
      customer,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: publicError(err, 'Something went wrong. Please try again.') }, { status: 500 });
  }
}
