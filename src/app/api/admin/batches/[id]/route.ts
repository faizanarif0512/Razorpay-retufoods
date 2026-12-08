import { invalidateCatalogue } from '@/lib/cache';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth/adminAccess';
import { updateBatch } from '@/lib/db/batches';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(req, 'inventory.stock');
  if (admin instanceof NextResponse) return admin;
  try {
    const { id } = await params;
    const body = await req.json();
    const batch = await updateBatch(id, body);
    console.log(`[BATCHES] admin ${admin.adminId} edited batch ${batch.batch_code}`, body);
    invalidateCatalogue(); // stock changed
    revalidatePath('/store', 'layout');
    return NextResponse.json({ success: true, batch });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Could not update batch' }, { status: 400 });
  }
}
