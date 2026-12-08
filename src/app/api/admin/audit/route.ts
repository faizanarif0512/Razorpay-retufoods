import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminAccess';
import { getSupabase } from '@/lib/db/supabase';

// Owner only: recent admin activity (who did what, when, from where)
export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req, 'settings');
  if (ctx instanceof NextResponse) return ctx;
  const sb = getSupabase();
  const [{ data: rows }, { data: admins }] = await Promise.all([
    sb.from('audit_logs').select('id, actor_type, actor_id, action, entity_type, entity_id, ip_address, created_at').in('actor_type', ['owner', 'ops']).order('created_at', { ascending: false }).limit(150),
    sb.from('admin_users').select('id, email'),
  ]);
  const email = new Map((admins || []).map((a: any) => [a.id, a.email]));
  return NextResponse.json({ success: true, entries: (rows || []).map((r: any) => ({ ...r, email: email.get(r.actor_id) || r.actor_id })) });
}
