import { invalidateCatalogue } from '@/lib/cache';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth/adminAccess';
import { listBatches, createBatch } from '@/lib/db/batches';
import { getSupabase } from '@/lib/db/supabase';

export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req, 'inventory.stock');
  if (guard instanceof NextResponse) return guard;
  try {
    const [batches, variants] = await Promise.all([
      listBatches(req.nextUrl.searchParams.get('variant_id') || undefined),
      getSupabase().from('product_variants').select('id, name, sku, stock_quantity, is_active, product:products(name)').order('product_id').order('pack_size'),
    ]);
    return NextResponse.json({ success: true, batches, variants: variants.data || [] });
  } catch (err: any) {
    console.error('[ADMIN BATCHES ERROR]', err);
    return NextResponse.json({ success: false, error: 'Could not load batches' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req, 'inventory.stock');
  if (admin instanceof NextResponse) return admin;
  try {
    const batch = await createBatch(await req.json());
    console.log(`[BATCHES] admin ${admin.adminId} received batch ${batch.batch_code} (${batch.quantity_received} units) for ${batch.variant_id}`);
    invalidateCatalogue(); // stock changed
    revalidatePath('/store', 'layout');
    return NextResponse.json({ success: true, batch });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Could not add batch' }, { status: 400 });
  }
}
