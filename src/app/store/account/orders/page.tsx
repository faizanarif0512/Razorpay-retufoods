import { getAuthenticatedCustomer } from '@/lib/auth/customer';
import { loadOrdersView } from '@/lib/db/customerViews';
import OrderHistoryPage from './Client';

export const dynamic = 'force-dynamic';

// Customer and orders load together on the server; guests still get the order lookup
export default async function Page() {
  const customer = await getAuthenticatedCustomer();
  const orders = customer ? await loadOrdersView(customer.id).catch(() => null) : [];
  return <OrderHistoryPage initialCustomer={customer} initialOrders={orders} />;
}
