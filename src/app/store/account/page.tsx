import { redirect } from 'next/navigation';
import { getAuthenticatedCustomer } from '@/lib/auth/customer';
import CustomerAccountHub from './Client';

export const dynamic = 'force-dynamic';

// Signed-in check happens on the server, so the page arrives ready (no spinner, no extra request)
export default async function Page() {
  const customer = await getAuthenticatedCustomer();
  if (!customer) redirect('/store/account/login?redirect=/store/account');
  return <CustomerAccountHub initialCustomer={customer} />;
}
