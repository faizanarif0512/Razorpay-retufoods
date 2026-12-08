import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminAccess';
import { getAdminAnalytics } from '@/lib/db/analytics';

// Admin-only analytics for the overview dashboard (read-only)
export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req, 'analytics');
  if (guard instanceof NextResponse) return guard;
  try {
    return NextResponse.json({ success: true, analytics: await getAdminAnalytics() });
  } catch (err: any) {
    console.error('[ADMIN ANALYTICS ERROR]', err);
    return NextResponse.json({ success: false, error: 'Could not load analytics' }, { status: 500 });
  }
}
