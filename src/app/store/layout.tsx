import type { ReactNode } from 'react';

// Coming Soon mode is applied per section: the shop itself ((shop)/layout.tsx) and new sign-ups
// close, while My Account, Contact and order confirmations stay open so existing customers can
// still sign in and reach their orders and subscriptions.
export default function StoreLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
