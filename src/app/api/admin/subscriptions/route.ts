import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminAccess';
import { getAllSubscriptionsAdmin, cycleTotalPaise } from '@/lib/db/subscriptions';
import { reconcileSubscriptionsWithRazorpay } from '@/lib/db/subscriptionSync';

export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req, 'subscriptions.view');
  if (guard instanceof NextResponse) return guard;
  try {
    const subs = await getAllSubscriptionsAdmin();
    return NextResponse.json({
      success: true,
      subscriptions: subs.map((s) => ({ ...s, cycle_total_paise: s.plan ? cycleTotalPaise(s.plan) : null })),
    });
  } catch (err: any) {
    console.error('[ADMIN SUBSCRIPTIONS ERROR]', err);
    return NextResponse.json({ success: false, error: 'Could not load subscriptions' }, { status: 500 });
  }
}

// "Sync with Razorpay": brings every subscription in line with Razorpay and lists what changed
export async function POST(req: NextRequest) {
  const guard = await requireAdmin(req, 'subscriptions.view');
  if (guard instanceof NextResponse) return guard;
  try {
    const result = await reconcileSubscriptionsWithRazorpay();
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    console.error('[SUBSCRIPTION SYNC ERROR]', err);
    return NextResponse.json({ success: false, error: 'Could not reach Razorpay. Please try again.' }, { status: 502 });
  }
}
