import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromRequest } from '@/lib/auth/admin';
import { getAdminAnalytics } from '@/lib/db/analytics';

// Admin-only analytics for the overview dashboard (read-only)
export async function GET(req: NextRequest) {
  if (!getAdminFromRequest(req)) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  try {
    return NextResponse.json({ success: true, analytics: await getAdminAnalytics() });
  } catch (err: any) {
    console.error('[ADMIN ANALYTICS ERROR]', err);
    return NextResponse.json({ success: false, error: 'Could not load analytics' }, { status: 500 });
  }
}
