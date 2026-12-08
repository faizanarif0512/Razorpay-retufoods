import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminAccess';
import { getAllSubscriptionsAdmin, cycleTotalPaise } from '@/lib/db/subscriptions';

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
