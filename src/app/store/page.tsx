import type { Metadata } from 'next';
import GutShotPage from '@/components/products/GutShotPage';

export const metadata: Metadata = {
  title: 'mi-biotics™ Gut Shot',
  description: 'A 75 ml chilled, live-culture fermented multi-millet probiotic shot. Six shots in every pack, one a day.',
};

// Rebuilt at most once a minute; checkout re-checks price and stock on the server
export const revalidate = 60;

export default function ShopPage() {
  return <GutShotPage />;
}
