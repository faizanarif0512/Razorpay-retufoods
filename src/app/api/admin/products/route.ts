import { invalidateCatalogue } from '@/lib/cache';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireAdmin, can } from '@/lib/auth/adminAccess';
import { getAllProducts, updateProduct, updateVariant } from '@/lib/db/service';

export async function GET(req: NextRequest) {
  try {
    const guard = await requireAdmin(req, 'inventory.stock');
  if (guard instanceof NextResponse) return guard;

    const products = await getAllProducts(true);
    return NextResponse.json({ success: true, products });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const guard = await requireAdmin(req, 'inventory.stock');
  if (guard instanceof NextResponse) return guard;

    const body = await req.json();
    const { type, id, data } = body;

    // Operations can change stock only; prices, names and on/off are master controls
    const keys = Object.keys(data || {});
    if (!can(guard.role, 'catalogue.edit') && (type !== 'variant' || keys.some((k) => k !== 'stock_quantity'))) {
      return NextResponse.json({ success: false, error: 'Your account can update stock only.' }, { status: 403 });
    }

    if (type === 'product') {
      await updateProduct(id, data);
    } else if (type === 'variant') {
      await updateVariant(id, data);
    } else {
      return NextResponse.json({ success: false, error: 'Invalid update type' }, { status: 400 });
    }

    // Show admin edits on the cached storefront immediately
    invalidateCatalogue();
    revalidatePath('/store', 'layout');
    revalidatePath('/api/products');

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
