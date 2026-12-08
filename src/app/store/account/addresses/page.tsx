import { redirect } from 'next/navigation';
import { getAuthenticatedCustomer } from '@/lib/auth/customer';
import { listAddresses } from '@/lib/db/addresses';
import SavedAddressesPage from './Client';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const customer = await getAuthenticatedCustomer();
  if (!customer) redirect('/store/account/login?redirect=/store/account/addresses');
  const addresses = await listAddresses(customer.id).catch(() => null);
  return <SavedAddressesPage initialAddresses={addresses} />;
}
