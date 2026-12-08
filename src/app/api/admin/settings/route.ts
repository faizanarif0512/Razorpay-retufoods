import { invalidateCatalogue } from '@/lib/cache';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth/adminAccess';
import { isComingSoon, setComingSoon } from '@/lib/db/settings';
import { getSupabase } from '@/lib/db/supabase';
import { PACKS } from '@/lib/packs';

// Site switches: Coming Soon mode, and which six-packs can be ordered
async function packStatus() {
  const ids = PACKS.map((p) => p.variantId).filter(Boolean) as string[];
  const { data, error } = await getSupabase().from('product_variants').select('id, is_active, stock_quantity, price_paise').in('id', ids);
  if (error) throw new Error(error.message);
  const byId = new Map((data || []).map((v: any) => [v.id, v]));
  return PACKS.map((p) => {
    const v: any = p.variantId ? byId.get(p.variantId) : null;
    return { key: p.key, name: p.name, group: p.group, contents: p.contents, variantId: p.variantId, exists: !!v, active: !!v?.is_active, stock: Number(v?.stock_quantity || 0), pricePaise: Number(v?.price_paise || 0) };
  });
}

export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req, 'settings');
  if (guard instanceof NextResponse) return guard;
  const [comingSoon, packs] = await Promise.all([isComingSoon(), packStatus()]);
  return NextResponse.json({ success: true, comingSoon, packs });
}

// POST { comingSoon: boolean } or { packVariantId: string, active: boolean }
export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req, 'settings');
  if (admin instanceof NextResponse) return admin;
  try {
    const body = await req.json();
    if (typeof body.packVariantId === 'string') {
      if (typeof body.active !== 'boolean') return NextResponse.json({ success: false, error: 'active must be true or false' }, { status: 400 });
      if (!PACKS.some((p) => p.variantId === body.packVariantId)) return NextResponse.json({ success: false, error: 'Unknown pack' }, { status: 400 });
      const { error } = await getSupabase().from('product_variants').update({ is_active: body.active, updated_at: new Date().toISOString() }).eq('id', body.packVariantId);
      if (error) throw new Error(error.message);
      console.log(`[ADMIN] admin ${admin.adminId} turned pack ${body.packVariantId} ${body.active ? 'on' : 'off'}`);
      invalidateCatalogue();
      revalidatePath('/store');
      revalidatePath('/store/products/[slug]', 'page');
      return NextResponse.json({ success: true, packs: await packStatus() });
    }
    const { comingSoon } = body;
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
