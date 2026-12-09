// One definition of what a subscription "counts as", shared by the admin dashboard, the
// Subscriptions tab, analytics and the Razorpay sync, so every screen shows the same numbers.
// Safe to import in client and server code (no database access).

type SubLike = { status: string; cancel_at_cycle_end?: boolean | null };

/** Paying or about to pay: the mandate is set up (authenticated = first charge still to come). */
export const ACTIVE_STATUSES = ['active', 'authenticated'] as const;
/** Razorpay is retrying a failed payment, or gave up (on hold). No box until it is fixed. */
export const FAILING_STATUSES = ['pending', 'halted'] as const;
/** Finished for good. */
export const ENDED_STATUSES = ['cancelled', 'completed', 'expired'] as const;

export const isActiveSub = (s: SubLike) => (ACTIVE_STATUSES as readonly string[]).includes(s.status);
export const isFailingSub = (s: SubLike) => (FAILING_STATUSES as readonly string[]).includes(s.status);
export const isEndedSub = (s: SubLike) => (ENDED_STATUSES as readonly string[]).includes(s.status);

/**
 * A box will be packed for this subscription's next charge: active (or starting), not set to
 * end after this cycle, and not skipped (a skip pauses the subscription).
 */
export const hasNextBox = (s: SubLike) => isActiveSub(s) && !s.cancel_at_cycle_end;
