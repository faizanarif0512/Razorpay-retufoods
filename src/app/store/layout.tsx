import type { ReactNode } from 'react';
import ComingSoon from '@/components/brand/ComingSoon';
import { shopClosedForVisitor } from '@/lib/comingSoon';

// Coming Soon mode (Admin → Settings) replaces every shop page for the public; admins still see the shop.
// Rendered per request so the switch and the admin bypass take effect straight away.
export const dynamic = 'force-dynamic';

export default async function StoreLayout({ children }: { children: ReactNode }) {
  if (await shopClosedForVisitor()) return <ComingSoon />;
  return <>{children}</>;
}
