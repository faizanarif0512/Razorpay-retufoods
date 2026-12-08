import { cachedProducts } from '@/lib/cache';
import { publicError } from '@/lib/publicError';
import { NextResponse } from 'next/server';
import { getAllProducts } from '@/lib/db/service';

export const revalidate = 60;

export async function GET() {
  try {
    const products = await cachedProducts();
    return NextResponse.json({ success: true, products });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: publicError(err, 'Something went wrong. Please try again.') }, { status: 500 });
  }
}
