import { NextRequest, NextResponse } from 'next/server';
import { getSubscriptionsDueToResume, setSubscriptionSkip, setSubscriptionFlags, syncSubscriptionFromRazorpay } from '@/lib/db/subscriptions';
import { resumeRazorpaySubscription, fetchRazorpaySubscription } from '@/lib/payments/razorpay';
import { reconcileSubscriptionsWithRazorpay } from '@/lib/db/subscriptionSync';

// Runs daily (vercel.json "crons"). Resumes subscriptions whose skipped delivery date has passed,
// then checks every subscription against Razorpay so the shop never drifts from it.
// Vercel calls it with "Authorization: Bearer <CRON_SECRET>".
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ success: false, error: 'Unauthorised' }, { status: 401 });
  }

  const due = await getSubscriptionsDueToResume(new Date());
  const results: { id: string; ok: boolean; error?: string }[] = [];

  for (const sub of due) {
    try {
      if (sub.status === 'paused' && sub.razorpay_subscription_id) {
        await resumeRazorpaySubscription(sub.razorpay_subscription_id);
        const entity = await fetchRazorpaySubscription(sub.razorpay_subscription_id);
        if (entity) await syncSubscriptionFromRazorpay(sub, entity, 'active');
        else await setSubscriptionFlags(sub.id, { status: 'active' });
      }
      // Cancelled or already resumed by hand: just clear the schedule
      await setSubscriptionSkip(sub.id, null, null);
      results.push({ id: sub.id, ok: true });
    } catch (err: any) {
      console.error('[RESUME SKIPPED ERROR]', sub.id, err);
      results.push({ id: sub.id, ok: false, error: err?.error?.description || err?.message });
    }
  }

  const sync = await reconcileSubscriptionsWithRazorpay().catch((err) => ({ error: err?.message || 'sync failed' }));
  if ('changes' in sync && sync.changes.length) console.warn('[SUBSCRIPTION SYNC] corrected', sync.changes);
  return NextResponse.json({ success: true, resumed: results, sync });
}
