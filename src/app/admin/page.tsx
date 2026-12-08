import '../admin-ui.css';
import React from 'react';
import { redirect } from 'next/navigation';
import { getAdminStats, getAllOrdersAdmin, getAllProducts } from '@/lib/db/service';
import { getAdminContextFromCookies, can } from '@/lib/auth/adminAccess';
import AdminDashboardClient from '@/components/admin/AdminDashboardClient';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  // Live session check (revocable, idle and absolute expiry) and the admin's current role
  const session = await getAdminContextFromCookies();
  if (!session) redirect('/admin/login');

  // Load in parallel: one round trip instead of three
  const [stats, orders, products] = await Promise.all([getAdminStats(), getAllOrdersAdmin(), getAllProducts(true)]);
  // Operations never receives revenue figures, not even hidden in the page data
  const safeStats = can(session.role, 'analytics') ? stats : { ...stats, grossSalesPaise: null };

  return (
    <AdminDashboardClient
      initialStats={safeStats}
      initialOrders={orders}
      initialProducts={products}
      adminEmail={session.email}
      adminName={session.name}
      adminRole={session.role}
    />
  );
}
