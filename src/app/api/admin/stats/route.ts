import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminAccess';
import { getAdminStats } from '@/lib/db/service';

export async function GET(req: NextRequest) {
  try {
    const guard = await requireAdmin(req, 'orders.view');
  if (guard instanceof NextResponse) return guard;

    const stats = await getAdminStats();
    return NextResponse.json({ success: true, stats });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
