import { redirect } from 'next/navigation';
import { getAuthenticatedCustomer } from '@/lib/auth/customer';
import { loadSubscriptionsView } from '@/lib/db/customerViews';
import CustomerSubscriptionsPage from './Client';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const customer = await getAuthenticatedCustomer();
  if (!customer) redirect('/store/account/login?redirect=/store/account/subscriptions');
  const initial = await loadSubscriptionsView(customer.id).catch(() => null);
  return <CustomerSubscriptionsPage initial={initial} />;
}
