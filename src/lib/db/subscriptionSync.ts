import { getSupabase } from './supabase';
import { getSubscriptionById, syncSubscriptionFromRazorpay, finishReplacement, type Subscription } from './subscriptions';
import { fetchRazorpaySubscription } from '../payments/razorpay';
import { ENDED_STATUSES } from '@/lib/subscriptionRules';

export type SyncChange = { id: string; customer: string | null; field: string; from: unknown; to: unknown };
export type SyncResult = { checked: number; changes: SyncChange[]; warnings: string[]; errors: string[] };

const sameTime = (a: string | null | undefined, b: number | null | undefined) =>
  (!a && !b) || (!!a && !!b && Math.abs(new Date(a).getTime() - b * 1000) < 60_000);

/**
 * Compares every subscription that is not finished with Razorpay (the source of truth for
 * payments) and corrects our copy: status, next charge date and number of paid cycles. Webhooks
 * normally keep these in step; this catches any webhook that was missed or arrived out of order.
 * Abandoned checkouts from the last 7 days are included, in case the customer did finish paying.
 */
export async function reconcileSubscriptionsWithRazorpay(): Promise<SyncResult> {
  const sb = getSupabase();
  const weekAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
  const { data, error } = await sb
    .from('subscriptions')
    .select('id, status, created_at, razorpay_subscription_id')
    .not('razorpay_subscription_id', 'is', null)
    .not('status', 'in', `(${ENDED_STATUSES.join(',')})`);
  if (error) throw new Error(error.message);
  const rows = (data || []).filter((r: any) => r.status !== 'created' || r.created_at >= weekAgo);

  const result: SyncResult = { checked: 0, changes: [], warnings: [], errors: [] };
  for (const row of rows as any[]) {
    try {
      const entity = await fetchRazorpaySubscription(row.razorpay_subscription_id);
      if (!entity) continue; // simulator or Razorpay not configured
      result.checked++;
      const sub = (await getSubscriptionById(row.id)) as Subscription;
      const diffs: SyncChange[] = [];
      const who = (sub as any).customer_email || (sub as any).customer_name || null;
      if (entity.status && entity.status !== sub.status) diffs.push({ id: sub.id, customer: who, field: 'status', from: sub.status, to: entity.status });
      if (typeof entity.paid_count === 'number' && entity.paid_count !== sub.paid_count)
        diffs.push({ id: sub.id, customer: who, field: 'paid cycles', from: sub.paid_count, to: entity.paid_count });
      if (!['cancelled', 'completed', 'expired'].includes(entity.status) && !sameTime(sub.next_charge_at, entity.charge_at))
        diffs.push({ id: sub.id, customer: who, field: 'next charge', from: sub.next_charge_at, to: entity.charge_at ? new Date(entity.charge_at * 1000).toISOString() : null });
      if (!diffs.length) continue;

      // A skipped box is paused on purpose in both places; never undo a skip from here
      const keepSkip = sub.status === 'paused' && (sub as any).skip_resume_at && entity.status === 'paused';
      const synced = await syncSubscriptionFromRazorpay(sub, entity, keepSkip ? 'paused' : undefined);
      // A plan or payment-method change finished in Razorpay but our webhook was missed: complete it
      if (sub.status === 'created' && ['authenticated', 'active'].includes(entity.status) && sub.replaces_subscription_id) {
        await finishReplacement(synced);
      }
      result.changes.push(...diffs);
      if (typeof entity.paid_count === 'number' && entity.paid_count > (sub.paid_count || 0)) {
        result.warnings.push(
          `${who || sub.id}: Razorpay shows ${entity.paid_count} paid cycle(s), the shop had ${sub.paid_count || 0}. Check that every paid box has an order.`
        );
      }
    } catch (err: any) {
      result.errors.push(`${row.id}: ${err?.error?.description || err?.message || 'could not check'}`);
    }
  }
  return result;
}
