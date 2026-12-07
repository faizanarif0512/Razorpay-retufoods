import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromRequest } from '@/lib/auth/admin';
import { isComingSoon, setComingSoon } from '@/lib/db/settings';

export async function GET(req: NextRequest) {
  if (!getAdminFromRequest(req)) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ success: true, comingSoon: await isComingSoon() });
}

// POST { comingSoon: boolean }
export async function POST(req: NextRequest) {
  const admin = getAdminFromRequest(req);
  if (!admin) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  try {
    const { comingSoon } = await req.json();
    if (typeof comingSoon !== 'boolean') {
      return NextResponse.json({ success: false, error: 'comingSoon must be true or false' }, { status: 400 });
    }
    await setComingSoon(comingSoon, admin.email);
    return NextResponse.json({ success: true, comingSoon });
  } catch (err: any) {
    console.error('[ADMIN SETTINGS ERROR]', err);
    return NextResponse.json({ success: false, error: 'Could not save the setting' }, { status: 500 });
  }
}
