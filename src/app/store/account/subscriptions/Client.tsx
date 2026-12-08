'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, AlertTriangle, MapPin } from 'lucide-react';
import { PACKS, FLAVOURS, packByVariant, boxContents, normaliseMix } from '@/lib/packs';

// "Your subscription" account page, built from the client's wireframe (page 5)
const ACCENT = '#EE1745';
const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const day = (iso?: string | Date | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata',  weekday: 'short', day: 'numeric', month: 'short' }) : '—');
const dayTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata',  weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';
const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata',  day: 'numeric', month: 'short', year: 'numeric' }) : '—');

const STATUS: Record<string, { label: string; cls: string }> = {
  authenticated: { label: 'Starting', cls: 'bg-blue-50 text-blue-700' },
  active: { label: 'Active', cls: 'bg-emerald-50 text-emerald-700' },
  pending: { label: 'Payment retrying', cls: 'bg-amber-50 text-amber-800' },
  halted: { label: 'On hold', cls: 'bg-red-50 text-red-700' },
  paused: { label: 'Paused', cls: 'bg-neutral-100 text-neutral-700' },
  cancelled: { label: 'Cancelled', cls: 'bg-neutral-100 text-neutral-500' },
  completed: { label: 'Completed', cls: 'bg-neutral-100 text-neutral-500' },
  expired: { label: 'Expired', cls: 'bg-neutral-100 text-neutral-500' },
};
const ENDED = ['cancelled', 'completed', 'expired'];

const NAV = [
  { label: 'Subscription', href: '/store/account/subscriptions' },
  { label: 'Orders', href: '/store/account/orders' },
  { label: 'Delivery address', href: '/store/account/addresses' },
  { label: 'Payment method', href: '#payment' },
  { label: 'Privacy & consent', href: '/store/account#privacy' },
];

function Dots({ variantId }: { variantId: string }) {
  const p = packByVariant(variantId);
  if (!p) return null;
  return (
    <span className="flex gap-1" aria-hidden>
      {p.shots.map((f, i) => (
        <span key={i} className="h-3 w-3 rounded-full" style={{ background: FLAVOURS[f].color }} />
      ))}
    </span>
  );
}

const card = 'rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6';
const pill = (on: boolean) =>
  `rounded-lg border px-3.5 py-2 text-xs font-semibold transition active:scale-[0.97] ${on ? 'bg-[#FDF1F3]' : 'bg-white border-neutral-300 hover:border-neutral-500'}`;
const outline = 'rounded-full border border-neutral-800 px-4 py-2 text-xs font-semibold hover:bg-neutral-50 active:scale-[0.97] transition-transform disabled:opacity-50';

export default function CustomerSubscriptionsPage({ initial }: { initial?: { subscriptions: any[]; plans: any[]; sellable: string[] } | null } = {}) {
  const router = useRouter();
  const [loading, setLoading] = useState(!initial);
  const [subs, setSubs] = useState<any[]>(initial?.subscriptions || []);
  const [plans, setPlans] = useState<any[]>(initial?.plans || []);
  const [sellable, setSellable] = useState<string[]>(initial?.sellable || []);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [weeks, setWeeks] = useState<string[]>([]);
  const [samePack, setSamePack] = useState(false);
  const [scope, setScope] = useState<'next' | 'all'>('next');
  const [editingAddress, setEditingAddress] = useState(false);
  const [address, setAddress] = useState<any>({});

  const load = useCallback(async () => {
    const res = await fetch('/api/customer/subscriptions', { cache: 'no-store' });
    if (res.status === 401) {
      router.replace('/store/account/login?redirect=/store/account/subscriptions');
      return;
    }
    const data = await res.json().catch(() => ({}));
    setSubs(data.subscriptions || []);
    setPlans(data.plans || []);
    setSellable(data.sellable || []);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    if (!initial) load(); // skip when the server already sent the data
  }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  const sub = subs.find((s) => !ENDED.includes(s.status));
  const past = subs.filter((s) => s !== sub);
  const effectivePlan = useMemo(() => (sub ? plans.find((p) => p.id === (sub.pending_plan_id || sub.plan_id)) || sub.plan : null), [sub, plans]);
  const packs = effectivePlan?.packs_per_cycle || sub?.plan?.packs_per_cycle || 2;
  const usualMix: string[] = sub ? normaliseMix(sub.box_mix, packs, sub.plan?.variant_id) : [];
  const nextMix: string[] = sub ? normaliseMix(sub.next_box_mix || sub.box_mix, packs, sub.plan?.variant_id) : [];
  const editUntil = sub?.edit_until ? new Date(sub.edit_until) : null;
  const nextLocked = !editUntil || editUntil.getTime() < Date.now();

  // Editor starts from what the next box will contain
  useEffect(() => {
    if (!sub) return;
    setWeeks(nextMix);
    setSamePack(false);
    setScope(nextLocked ? 'all' : 'next');
  }, [sub?.id, sub?.next_box_mix, sub?.box_mix, packs]); // eslint-disable-line react-hooks/exhaustive-deps

  const setWeek = (i: number, v: string) => setWeeks((w) => (samePack ? w.map(() => v) : w.map((x, j) => (j === i ? v : x))));
  const dirty = JSON.stringify(weeks) !== JSON.stringify(scope === 'all' ? usualMix : nextMix) || (scope === 'all' && !!sub?.next_box_mix);

  // optimistic: change shown on screen straight away; undone with a message if the save fails
  async function act(action: string, extra: Record<string, any> = {}, okText = 'Saved.', optimistic?: (s: any) => any) {
    if (!sub) return;
    const snapshot = subs;
    if (optimistic) {
      setSubs((list) => list.map((x) => (x.id === sub.id ? optimistic(x) : x)));
      setMessage({ ok: true, text: okText });
    } else setMessage(null);
    setBusy(action);
    try {
      const res = await fetch('/api/customer/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscriptionId: sub.id, action, ...extra }),
      });
      const data = await res.json().catch(() => null);
      if (!data?.success) throw new Error(data?.error || 'Something went wrong');
      setMessage({ ok: true, text: typeof okText === 'string' ? okText : 'Saved.' });
      setEditingAddress(false);
      // Show the change at once; the full refresh runs quietly behind it
      if (data.subscription) setSubs((list) => list.map((x) => (x.id === data.subscription.id ? { ...x, ...data.subscription } : x)));
      load();
    } catch (err: any) {
      if (optimistic) {
        setSubs(snapshot);
        setMessage({ ok: false, text: `Couldn’t save, so your change was undone. ${err.message}` });
      } else setMessage({ ok: false, text: err.message });
    } finally {
      setBusy(null);
    }
  }

  // Preload the secure payment window so it opens without a wait
  useEffect(() => {
    if (typeof window !== 'undefined' && !(window as any).Razorpay) {
      const tag = document.createElement('script');
      tag.src = 'https://checkout.razorpay.com/v1/checkout.js';
      tag.async = true;
      document.body.appendChild(tag);
    }
  }, []);

  // Change plan or payment method: authorise a new mandate that takes over from the next box
  async function replace(kind: 'plan' | 'payment', planId?: string) {
    if (!sub) return;
    setBusy(kind === 'plan' ? `plan:${planId}` : 'payment');
    setMessage(null);
    try {
      const res = await fetch('/api/customer/subscriptions/replace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscriptionId: sub.id, planId }),
      });
      const d = await res.json().catch(() => null);
      if (!d?.success) throw new Error(d?.error || 'We couldn’t start this change. Please try again.');
      for (let i = 0; i < 40 && !(window as any).Razorpay; i++) await new Promise((r) => setTimeout(r, 100));
      if (!(window as any).Razorpay) throw new Error('Couldn’t open the secure payment window. Please check your connection and try again.');
      await new Promise<void>((resolve, reject) => {
        const rzp = new (window as any).Razorpay({
          key: d.keyId,
          subscription_id: d.razorpaySubscriptionId,
          name: 'Retü Foods',
          description: kind === 'plan' ? `Switch to ${d.planName}` : 'Update payment method',
          image: '/img/retu_logo-da9f748d.png',
          prefill: { name: d.customer.name, email: d.customer.email, contact: d.customer.phone },
          readonly: { email: !!d.customer.email, contact: !!d.customer.phone },
          theme: { color: ACCENT },
          handler: async (r: any) => {
            try {
              const c = await fetch('/api/customer/subscriptions/replace', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  confirm: true,
                  newSubscriptionId: d.newSubscriptionId,
                  razorpayPaymentId: r.razorpay_payment_id,
                  razorpaySubscriptionId: r.razorpay_subscription_id,
                  razorpaySignature: r.razorpay_signature,
                }),
              }).then((x) => x.json());
              if (!c.success) throw new Error(c.error);
              resolve();
            } catch (e: any) {
              reject(new Error(e.message || 'We couldn’t confirm the change. Nothing has been charged.'));
            }
          },
          modal: { ondismiss: () => reject(new Error('No changes made.')) },
        });
        rzp.on('payment.failed', () => reject(new Error('The authorisation didn’t go through. Nothing has changed.')));
        rzp.open();
      });
      setMessage({
        ok: true,
        text: kind === 'plan' ? `Done. Your plan changes from your next box on ${day(d.startsOn)}.` : `Done. Your new payment method is used from your next box on ${day(d.startsOn)}.`,
      });
      await load();
    } catch (e: any) {
      setMessage({ ok: e.message === 'No changes made.', text: e.message });
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin" style={{ color: ACCENT }} />
      </div>
    );
  }

  const st = sub ? STATUS[sub.status] || { label: sub.status, cls: 'bg-neutral-100' } : null;
  const interval = effectivePlan?.interval_weeks || sub?.plan?.interval_weeks || 2;
  const comingUp = sub?.next_charge_at && ['active', 'authenticated'].includes(sub.status) && !sub.cancel_at_cycle_end
    ? [0, 1, 2].map((k) => ({
        at: new Date(new Date(sub.next_charge_at).getTime() + k * interval * 7 * 86400000),
        mix: k === 0 ? nextMix : usualMix,
        tag: k === 0 ? (nextLocked ? 'Being prepared' : sub.next_box_mix ? 'Edited' : 'Editable') : 'Your usual mix',
      }))
    : [];

  return (
    <div className="bg-neutral-50 min-h-[80vh]">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 grid gap-6 lg:grid-cols-[180px_minmax(0,1fr)]">
        <nav className="flex lg:flex-col gap-1 overflow-x-auto" aria-label="Account">
          {NAV.map((n) => (
            <Link
              key={n.label}
              href={n.href}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm ${n.label === 'Subscription' ? 'bg-white border border-neutral-200 font-semibold' : 'text-neutral-600 hover:text-black'}`}
            >
              {n.label}
            </Link>
          ))}
        </nav>

        <main className="space-y-4">
          <h1 className="text-3xl font-bold">Your subscription</h1>
          {message && (
            <p className={`rounded-lg p-3 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{message.text}</p>
          )}

          {!sub ? (
            <div className={`${card} text-center`}>
              <p className="font-semibold">You don’t have an active subscription.</p>
              <Link href="/store" className="mt-4 inline-block rounded-full px-6 py-3 text-sm font-semibold text-white" style={{ background: ACCENT }}>
                Choose a pack and a plan
              </Link>
            </div>
          ) : (
            <>
              {/* Plan */}
              <section className={card}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Plan</p>
                    <p className="mt-1 text-lg font-bold">Every {sub.plan?.interval_weeks} weeks</p>
                    <p className="text-sm text-neutral-600">
                      {sub.plan?.packs_per_cycle} six-packs per box ({(sub.plan?.packs_per_cycle || 0) * 6} shots) · {sub.cycle_total_paise ? inr(sub.cycle_total_paise) : ''} per box, including GST and delivery
                    </p>
                  </div>
                  {st && <span className={`rounded-full px-3 py-1 text-xs font-semibold ${st.cls}`}>{st.label}</span>}
                </div>
                {sub.pending_plan_id && effectivePlan && (
                  <p className="mt-3 text-sm rounded-lg bg-[#FDF1F3] p-2.5">Changing to every {effectivePlan.interval_weeks} weeks from your next box.</p>
                )}
                {['active', 'authenticated'].includes(sub.status) && plans.length > 1 && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold">Change plan (from the next box):</span>
                    {plans
                      .slice()
                      .sort((a, b) => a.interval_weeks - b.interval_weeks)
                      .map((p) => {
                        const on = (sub.pending_plan_id || sub.plan_id) === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            disabled={!!busy || on}
                            onClick={() =>
                              window.confirm(
                                `Switch to every ${p.interval_weeks} weeks (${p.packs_per_cycle} six-packs, ${inr(p.cycle_total_paise)} per box) from your next box on ${day(sub.next_charge_at)}?\n\nYou’ll confirm it once in the secure payment window. Nothing is charged today.`
                              ) && replace('plan', p.id)
                            }
                            className={pill(on)}
                            style={on ? { borderColor: ACCENT, boxShadow: `0 0 0 1px ${ACCENT}` } : undefined}
                          >
                            {busy === `plan:${p.id}` ? <Loader2 className="mx-auto h-3.5 w-3.5 animate-spin" /> : `Every ${p.interval_weeks} weeks`}
                          </button>
                        );
                      })}
                  </div>
                )}
                {(sub.status === 'pending' || sub.status === 'halted') && (
                  <p className="mt-4 flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    {sub.status === 'halted'
                      ? 'All payment retries failed, so deliveries are on hold. Please check your UPI AutoPay mandate or card.'
                      : 'Your last payment didn’t go through. We’re retrying it automatically.'}
                    {sub.last_failure_reason ? ` (${sub.last_failure_reason})` : ''}
                  </p>
                )}
                {sub.status === 'paused' && (
                  <p className="mt-4 rounded-lg bg-neutral-100 p-3 text-sm">
                    {sub.skip_resume_at
                      ? `Skipping the box due on ${day(sub.skipped_charge_at)}. Your subscription resumes automatically on ${day(sub.skip_resume_at)}.`
                      : 'Paused. No charges or deliveries until you resume.'}
                  </p>
                )}
              </section>

              {/* Next box */}
              {['active', 'authenticated', 'paused'].includes(sub.status) && (
                <section className={card}>
                  <h2 className="text-lg font-bold">Next box</h2>
                  <p className="text-sm text-neutral-600">
                    {sub.next_charge_at ? (
                      <>Dispatches {day(sub.next_charge_at)} · {nextLocked ? 'Changes now apply to the box after' : <>Edit until {dayTime(sub.edit_until)}</>} (48 hours before dispatch)</>
                    ) : (
                      'Your first box is being prepared.'
                    )}
                  </p>

                  <button
                    type="button"
                    onClick={() => {
                      const on = !samePack;
                      setSamePack(on);
                      if (on) setWeeks((w) => w.map(() => w[0]));
                    }}
                    className={`mt-3 ${pill(samePack)}`}
                    style={samePack ? { borderColor: ACCENT } : undefined}
                    aria-pressed={samePack}
                  >
                    Same pack every week
                  </button>

                  <div className="mt-3 space-y-2">
                    {weeks.map((v, i) => (
                      <div key={i} className="flex flex-wrap items-center gap-3 rounded-xl border border-neutral-200 p-3">
                        <span className="w-14 text-sm font-semibold">Week {i + 1}</span>
                        <Dots variantId={v} />
                        <select
                          value={v}
                          onChange={(e) => setWeek(i, e.target.value)}
                          disabled={samePack && i > 0}
                          aria-label={`Pack for week ${i + 1}`}
                          className="min-w-[200px] flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm disabled:bg-neutral-50"
                        >
                          {PACKS.map((p) => {
                            const ok = !!p.variantId && sellable.includes(p.variantId);
                            return (
                              <option key={p.key} value={p.variantId || p.key} disabled={!ok}>
                                {p.name}{ok ? '' : ' (coming soon)'}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    ))}
                  </div>

                  <p className="mt-4 text-sm font-semibold">Apply this mix to</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button type="button" disabled={nextLocked} onClick={() => setScope('next')} className={`${pill(scope === 'next')} disabled:opacity-50`} style={scope === 'next' ? { borderColor: ACCENT } : undefined}>
                      Next box only
                    </button>
                    <button type="button" onClick={() => setScope('all')} className={pill(scope === 'all')} style={scope === 'all' ? { borderColor: ACCENT } : undefined}>
                      This and every future box
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm font-semibold">In this box: {boxContents(weeks)}</p>
                    <button
                      type="button"
                      disabled={!!busy || !dirty}
                      onClick={() =>
                        act('mix', { mix: weeks, scope }, scope === 'next' ? 'Saved. Your next box will have this mix.' : 'Saved. This is now your usual mix for every box.', (s) =>
                          scope === 'next' ? { ...s, next_box_mix: weeks } : { ...s, box_mix: weeks, next_box_mix: null }
                        )
                      }
                      className="rounded-full px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 inline-flex items-center gap-2"
                      style={{ background: ACCENT }}
                    >
                      {busy === 'mix' && <Loader2 className="h-4 w-4 animate-spin" />} Save changes
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-neutral-500">All packs in a box arrive together. Each week’s pack is the one to open that week. Same price whatever the mix.</p>
                </section>
              )}

              {/* Coming up */}
              {comingUp.length > 0 && (
                <section className={card}>
                  <h2 className="text-lg font-bold">Coming up</h2>
                  <ul className="mt-2 divide-y divide-neutral-100">
                    {comingUp.map((c, i) => (
                      <li key={i} className="grid grid-cols-[110px_minmax(0,1fr)_auto] items-center gap-3 py-3 text-sm">
                        <span className="font-semibold">{day(c.at)}</span>
                        <span className="text-neutral-700">{c.mix.map((v, w) => `Wk ${w + 1}: ${packByVariant(v)?.name || '—'}`).join(' · ')}</span>
                        <span className="text-xs text-neutral-500">{c.tag}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Delivery address */}
              <section className={card}>
                <h2 className="text-lg font-bold flex items-center gap-1.5"><MapPin className="h-4 w-4" /> Delivering to</h2>
                {editingAddress ? (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {[
                      ['name', 'Full name'],
                      ['phone', 'Receiver’s mobile number'],
                      ['address_line1', 'Address line 1'],
                      ['address_line2', 'Address line 2'],
                      ['city', 'City'],
                      ['state', 'State'],
                      ['postal_code', 'PIN code'],
                    ].map(([k, label]) => (
                      <input
                        key={k}
                        placeholder={label}
                        aria-label={label}
                        value={address[k] || ''}
                        onChange={(e) => setAddress((a: any) => ({ ...a, [k]: e.target.value }))}
                        className="rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-800"
                      />
                    ))}
                    <div className="flex gap-2 sm:col-span-2">
                      <button type="button" onClick={() => act('address', { address }, 'Delivery address updated for your next boxes.')} disabled={!!busy} className="rounded-full px-5 py-2 text-sm font-semibold text-white disabled:opacity-60" style={{ background: ACCENT }}>
                        Save address
                      </button>
                      <button type="button" onClick={() => setEditingAddress(false)} className="rounded-full px-4 py-2 text-sm">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-neutral-700">
                      {sub.customer_name}, {sub.shipping_address_line1}
                      {sub.shipping_address_line2 ? `, ${sub.shipping_address_line2}` : ''}, {sub.shipping_city}, {sub.shipping_state} {sub.shipping_postal_code} · {sub.shipping_phone || sub.customer_phone}
                    </p>
                    <button
                      type="button"
                      className={outline}
                      onClick={() => {
                        setEditingAddress(true);
                        setAddress({
                          name: sub.customer_name,
                          phone: sub.shipping_phone || sub.customer_phone,
                          address_line1: sub.shipping_address_line1,
                          address_line2: sub.shipping_address_line2,
                          city: sub.shipping_city,
                          state: sub.shipping_state,
                          postal_code: sub.shipping_postal_code,
                        });
                      }}
                    >
                      Change address
                    </button>
                  </div>
                )}
              </section>

              {/* Skip, pause or cancel */}
              <section className={card}>
                <h2 className="text-lg font-bold">Skip, pause or cancel</h2>
                <p className="mt-1 text-xs text-neutral-600">
                  Any change made at least 48 hours before dispatch applies to the next box. No fees. You get a notice at least 24 hours before every payment.
                </p>
                {sub.status === 'authenticated' && (
                  <p className="mt-2 rounded-lg bg-neutral-100 p-2.5 text-xs text-neutral-700">
                    Your plan starts with your first box on {day(sub.next_charge_at)}. Skip and pause become available once that box has been charged. Until then you can change the mix, address or plan, or cancel.
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {sub.status === 'active' && !sub.cancel_at_cycle_end && sub.next_charge_at && (
                    <button
                      type="button"
                      className={outline}
                      disabled={!!busy}
                      onClick={() =>
                        window.confirm(`Skip the box due on ${day(sub.next_charge_at)}? You won’t be charged for it, and your subscription resumes automatically the day after.`) &&
                        act('skip', {}, 'Done. That box is skipped and you won’t be charged for it.')
                      }
                    >
                      Skip next box
                    </button>
                  )}
                  {sub.status === 'active' && !sub.cancel_at_cycle_end && (
                    <button type="button" className={outline} disabled={!!busy} onClick={() => window.confirm('Pause your subscription? No charges or deliveries until you resume.') && act('pause', {}, 'Paused. No charges or deliveries until you resume.')}>
                      Pause subscription
                    </button>
                  )}
                  {sub.status === 'paused' && (
                    <button type="button" className="rounded-full px-4 py-2 text-xs font-semibold text-white disabled:opacity-50" style={{ background: ACCENT }} disabled={!!busy} onClick={() => act('resume', {}, 'Welcome back! Your subscription is active again.')}>
                      {sub.skip_resume_at ? 'Resume now' : 'Resume subscription'}
                    </button>
                  )}
                  {!sub.cancel_at_cycle_end && (
                    <button type="button" className={outline} disabled={!!busy} onClick={() => window.confirm('Cancel your subscription? You won’t be charged again.') && act('cancel', {}, 'Your subscription has been cancelled.')}>
                      Cancel subscription
                    </button>
                  )}
                </div>
              </section>

              {/* Payment */}
              <section id="payment" className={card}>
                <h2 className="text-lg font-bold">Payment</h2>
                <p className="mt-1 text-sm text-neutral-700">
                  Recurring payment by the UPI AutoPay mandate or card you set up when you subscribed. You get a reminder at least 24 hours before every charge.
                </p>
                {['active', 'authenticated'].includes(sub.status) && !sub.cancel_at_cycle_end && (
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() =>
                      window.confirm(`Use a different UPI ID or card from your next box on ${day(sub.next_charge_at)}?\n\nYou’ll set it up in the secure payment window. Nothing is charged today.`) && replace('payment')
                    }
                    className={`mt-3 ${outline} inline-flex items-center gap-2`}
                  >
                    {busy === 'payment' && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Change payment method
                  </button>
                )}
              </section>

              {/* Past boxes */}
              {sub.orders?.length > 0 && (
                <section className={card}>
                  <h2 className="text-lg font-bold">Past boxes</h2>
                  <ul className="mt-2 divide-y divide-neutral-100 text-sm">
                    {sub.orders.map((o: any) => (
                      <li key={o.id} className="flex flex-wrap justify-between gap-2 py-2">
                        <Link href={`/store/order-confirmation/${o.order_reference}`} className="font-medium underline">{o.order_reference}</Link>
                        <span className="text-neutral-600">{date(o.created_at)} · {inr(o.total_paise)} · <span className="capitalize">{o.fulfilment_status}</span></span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}

          {past.length > 0 && (
            <section className={card}>
              <h2 className="text-lg font-bold">Earlier subscriptions</h2>
              <ul className="mt-2 divide-y divide-neutral-100 text-sm">
                {past.map((s) => (
                  <li key={s.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>{s.plan?.name} · started {date(s.created_at)}</span>
                    <span className="text-neutral-500">{(STATUS[s.status] || { label: s.status }).label} · {s.orders?.length || 0} boxes</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
