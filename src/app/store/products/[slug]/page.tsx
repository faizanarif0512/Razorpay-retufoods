import GutShotPage from '@/components/products/GutShotPage';

// Old product links open the Gut Shot page with that pack selected
export const revalidate = 60;

const PACK_FOR_SLUG: Record<string, string> = {
  'mibiotics-discovery-duo': 'lychee-mango',
  'mibiotics-mango': 'mango',
  'mibiotics-lychee': 'lychee',
};

export default async function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <GutShotPage initialPackKey={PACK_FOR_SLUG[slug]} />;
}
