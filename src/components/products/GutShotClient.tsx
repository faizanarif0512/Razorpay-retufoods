'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, Loader2, CheckCircle2, AlertCircle, PlayCircle } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { PACKS, FLAVOURS, PackDef } from '@/lib/packs';
import { dimsOf } from '@/lib/imageDims';

// mi-biotics™ Gut Shot product page, built from the client's wireframe (pages 1–2):
// 1. choose a pack → 2. choose how often → 3. check the PIN code → Buy now (intro) / Subscribe.

export type SellablePack = {
  variantId: string;
  productId: string;
  name: string;
  productName: string;
  sku: string;
  flavor: string;
  pricePaise: number;
  stock: number;
  imageUrl: string | null;
  gallery: string[];
};
export type PlanInfo = { id: string; interval_weeks: number; packs_per_cycle: number; price_paise: number; shipping_paise: number };
export type ProductInfo = { ingredients: string; nutrition: Record<string, any>; usage: string };

const ACCENT = '#EE1745';
const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
type Freq = 'intro' | string; // 'intro' or a plan id

function Dots({ pack, size = 12 }: { pack: PackDef; size?: number }) {
  return (
    <span className="flex gap-1" aria-hidden>
      {pack.shots.map((f, i) => (
        <span key={i} className="rounded-full" style={{ width: size, height: size, background: FLAVOURS[f].color }} />
      ))}
    </span>
  );
}

export default function GutShotClient({
  sellable,
  plans,
  product,
  initialPackKey,
}: {
  sellable: Record<string, SellablePack>;
  plans: PlanInfo[];
  product: ProductInfo | null;
  initialPackKey?: string;
}) {
  const router = useRouter();
  const { addItem, clearCart, setIsCartOpen } = useCart();
  const isSellable = (p: PackDef) => !!(p.variantId && sellable[p.variantId]);
  const firstSellable = PACKS.find(isSellable);
  const [packKey, setPackKey] = useState<string>(
    (initialPackKey && PACKS.find((p) => p.key === initialPackKey && isSellable(p))?.key) || firstSellable?.key || PACKS[0].key
  );
  const sortedPlans = useMemo(() => [...plans].sort((a, b) => a.interval_weeks - b.interval_weeks), [plans]);
  const [freq, setFreq] = useState<Freq>(sortedPlans.find((p) => p.interval_weeks === 2)?.id || sortedPlans[0]?.id || 'intro');
  const [pin, setPin] = useState('');
  const [pinState, setPinState] = useState<{ s: 'idle' | 'checking' | 'ok' | 'no' | 'bad'; city?: string }>({ s: 'idle' });
  const [elig, setElig] = useState<{ signedIn: boolean; firstTimeBuyer: boolean | null; hasSubscription: boolean } | null>(null);
  const [heroIdx, setHeroIdx] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pack = PACKS.find((p) => p.key === packKey)!;
  const sp = pack.variantId ? sellable[pack.variantId] : undefined;
  const plan = sortedPlans.find((p) => p.id === freq);

  // Who is buying: the introductory six-pack is for first-time customers only, once
  useEffect(() => {
    // Warm up the next pages so Buy now / Subscribe open instantly
    router.prefetch('/store/checkout');
    router.prefetch('/store/subscribe');
    fetch('/api/subscriptions/plans')
      .then((r) => r.json())
      .then((d) => d.success && setElig(d.eligibility))
      .catch(() => {});
    try {
      const saved = localStorage.getItem('retu_pin');
      if (saved && /^\d{6}$/.test(saved)) {
        setPin(saved);
        checkPin(saved);
      }
    } catch {}
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const introBlocked = elig?.signedIn && elig.firstTimeBuyer === false;
  useEffect(() => {
    if (freq === 'intro' && introBlocked && sortedPlans[0]) setFreq(sortedPlans.find((p) => p.interval_weeks === 2)?.id || sortedPlans[0].id);
  }, [introBlocked]); // eslint-disable-line react-hooks/exhaustive-deps

  // Returns the result too, so Buy now can check a typed PIN itself instead of needing a second click
  async function checkPin(value = pin): Promise<'ok' | 'no' | 'bad' | 'idle'> {
    const p = value.trim();
    if (!/^\d{6}$/.test(p)) {
      setPinState({ s: 'bad' });
      return 'bad';
    }
    setPinState({ s: 'checking' });
    try {
      const d = await fetch(`/api/pincode/${p}`).then((r) => r.json());
      if (!d.success || !d.valid) {
        setPinState({ s: 'bad' });
        return 'bad';
      }
      setPinState(d.serviceable ? { s: 'ok', city: d.city } : { s: 'no', city: d.city });
      try {
        localStorage.setItem('retu_pin', p);
      } catch {}
      return d.serviceable ? 'ok' : 'no';
    } catch {
      setPinState({ s: 'idle' });
      return 'idle';
    }
  }

  // Coming back with the browser Back button must not leave the button stuck on its spinner
  useEffect(() => {
    const reset = () => setBusy(false);
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  // Gallery: the selected pack first, then its other photos; empty slots keep the wireframe labels
  const images = useMemo(() => [sp?.imageUrl, ...(sp?.gallery || [])].filter(Boolean) as string[], [sp]);
  useEffect(() => setHeroIdx(0), [packKey]);
  const thumbs = ['Shot close-up', 'Label / ingredients', 'Millet story', 'Video'];

  const weeks = plan ? plan.packs_per_cycle : 1;
  const perFlavour = (n: number) => {
    const c: Record<string, number> = {};
    for (const f of pack.shots) c[FLAVOURS[f].name] = (c[FLAVOURS[f].name] || 0) + n;
    return Object.entries(c).map(([k, v]) => `${v} ${k}`).join(' + ');
  };
  const priceLabel = freq === 'intro' ? (sp ? inr(sp.pricePaise) : '—') : plan ? inr(plan.price_paise + plan.shipping_paise) : '—';

  async function proceed() {
    setError(null);
    if (!sp) return setError('This pack is coming soon. Please choose the Lychee & Mango launch pack.');
    // A typed PIN that was not checked yet is checked now, in the same click
    let pinResult: string = pinState.s;
    if (pinResult !== 'ok' && /^\d{6}$/.test(pin.trim())) {
      setBusy(true);
      pinResult = await checkPin(pin);
      setBusy(false);
    }
    if (pinResult !== 'ok') {
      return setError(
        pinResult === 'no'
          ? 'We don’t deliver chilled to this PIN code yet.'
          : pinResult === 'idle' && /^\d{6}$/.test(pin.trim())
            ? 'We couldn’t check your PIN code. Please try again.'
            : 'Enter your 6-digit PIN code to check delivery.'
      );
    }
    if (freq === 'intro') {
      if (introBlocked) return setError('The introductory six-pack is for first-time customers. Choose a 2-week or 4-week plan.');
      setBusy(true);
      clearCart();
      addItem({
        productId: sp.productId,
        variantId: sp.variantId,
        productName: sp.productName,
        variantName: sp.name,
        flavor: sp.flavor,
        sku: sp.sku,
        packSize: 6,
        unitPricePaise: sp.pricePaise,
        quantity: 1,
        imageUrl: sp.imageUrl || '',
      });
      setIsCartOpen(false);
      router.push(`/store/checkout?pin=${pin}`);
      return;
    }
    if (elig?.hasSubscription) return setError('You already have a subscription. Change it from your account.');
    setBusy(true);
    router.push(`/store/subscribe?plan=${encodeURIComponent(freq)}&pack=${encodeURIComponent(sp.variantId)}&pin=${pin}`);
  }

  const card = (selected: boolean, disabled: boolean) =>
    `relative w-full text-left rounded-xl border p-3.5 transition active:scale-[0.99] ${
      disabled ? 'cursor-not-allowed bg-neutral-50 border-neutral-200 opacity-70' : selected ? 'bg-[#FDF1F3]' : 'bg-white border-neutral-200 hover:border-neutral-400'
    }`;
  const selStyle = (selected: boolean) => (selected ? { borderColor: ACCENT, boxShadow: `0 0 0 1px ${ACCENT}` } : undefined);

  const PackCard = (p: PackDef) => {
    const ok = isSellable(p);
    const selected = p.key === packKey;
    return (
      <button key={p.key} type="button" disabled={!ok} aria-pressed={selected} onClick={() => setPackKey(p.key)} className={card(selected, !ok)} style={selStyle(selected)}>
        <span className="flex items-start justify-between gap-2">
          <span className="text-sm font-semibold">{p.name}</span>
          {(p.badge || !ok) && <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 text-right">{ok ? p.badge : 'Coming soon'}</span>}
        </span>
        <span className="mt-2 block"><Dots pack={p} /></span>
        <span className="mt-2 block text-xs text-neutral-500">{p.contents}</span>
      </button>
    );
  };

  const FreqRow = ({ id, title, desc, price, unit, disabled, note }: { id: Freq; title: string; desc: string; price: string; unit: string; disabled?: boolean; note?: string }) => {
    const selected = freq === id;
    return (
      <button type="button" disabled={disabled} aria-pressed={selected} onClick={() => setFreq(id)} className={`${card(selected, !!disabled)} flex items-center justify-between gap-4`} style={selStyle(selected)}>
        <span>
          <span className="block text-sm font-semibold">{title}</span>
          <span className="block text-sm text-neutral-600">{desc}</span>
          {note && <span className="block mt-1 text-xs text-neutral-500">{note}</span>}
        </span>
        <span className="text-right shrink-0">
          <span className="block text-base font-bold">{price}</span>
          <span className="block text-[11px] text-neutral-500">{unit}</span>
        </span>
      </button>
    );
  };

  const faqs = [
    { q: 'Which flavours are in a mixed pack?', a: 'A mixed pack has six shots: three of each flavour named on the pack. The Lychee & Mango launch pack has 3 Lychee and 3 Mango shots.' },
    { q: 'When will single-flavour packs arrive?', a: 'Lychee, Mango and Spicy Jeera single-flavour packs, and the Spicy Jeera mixed packs, are coming soon. They will appear here as soon as they are ready to order.' },
    { q: 'How do I change my plan?', a: 'Go to your account → Subscription. You can switch between every 2 and every 4 weeks, choose a pack for each week of your next box, or skip, pause or cancel, up to 48 hours before dispatch. No fees.' },
  ];
  const nutrition = product?.nutrition && typeof product.nutrition === 'object' ? Object.entries(product.nutrition) : [];

  return (
    <div className="bg-white">
      <div className="mx-auto max-w-6xl px-4 sm:px-8 py-6">
        <nav className="text-sm text-neutral-500" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-neutral-900">Home</Link> / <Link href="/store" className="hover:text-neutral-900">Shop</Link> / <span className="text-neutral-800">mi-biotics™ Gut Shot</span>
        </nav>

        <div className="mt-6 grid gap-10 lg:grid-cols-2">
          {/* Gallery */}
          <div className="lg:sticky lg:top-24 self-start">
            <div className="aspect-square rounded-2xl border border-neutral-200 bg-neutral-50 overflow-hidden flex items-center justify-center">
              {images[heroIdx] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={images[heroIdx]} {...dimsOf(images[heroIdx])} fetchPriority="high" alt={`${pack.name} six-pack`} className="h-full w-full object-contain" />
              ) : (
                <span className="text-sm text-neutral-400">{pack.name} six-pack</span>
              )}
            </div>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {thumbs.map((label, i) => {
                const src = images[i + 1];
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => src && setHeroIdx(i + 1)}
                    className={`aspect-square rounded-xl border overflow-hidden flex items-center justify-center text-[11px] text-neutral-500 ${src ? 'border-neutral-200 hover:border-neutral-400' : 'border-dashed border-neutral-300 bg-neutral-50 cursor-default'}`}
                    aria-label={label}
                    style={heroIdx === i + 1 ? { borderColor: ACCENT } : undefined}
                  >
                    {src ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={src} {...dimsOf(src)} loading="lazy" decoding="async" alt={label} className="h-full w-full object-cover" />
                    ) : (
                      <span className="px-1 text-center flex flex-col items-center gap-1">{label === 'Video' && <PlayCircle className="h-4 w-4" />}{label}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Buy box */}
          <div>
            <h1 className="text-3xl font-bold tracking-tight">mi-biotics™ Gut Shot</h1>
            <p className="mt-2 text-neutral-600">A 75 ml chilled, live-culture fermented multi-millet probiotic shot. Six shots in every pack, one a day.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {['Patented', 'Plant-based', 'Fermented multi-millet', 'Live cultures', 'Kept chilled'].map((c) => (
                <span key={c} className="rounded-full px-3 py-1 text-xs font-medium" style={{ background: '#FBE1E6', color: ACCENT }}>{c}</span>
              ))}
            </div>

            <h2 className="mt-7 text-lg font-bold">1. Choose your pack</h2>
            <p className="mt-2 text-base text-neutral-600">Mixed packs · 3 + 3</p>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5">{PACKS.filter((p) => p.group === 'mixed').map(PackCard)}</div>
            <p className="mt-4 text-base text-neutral-600">Single-flavour packs · 6 of one</p>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5">{PACKS.filter((p) => p.group === 'single').map(PackCard)}</div>

            <h2 className="mt-7 text-lg font-bold">2. Choose how often</h2>
            <div className="mt-3 space-y-2.5">
              <FreqRow
                id="intro"
                title="Introductory six-pack"
                desc="One-time order of 1 six-pack (6 shots). First-time customers only, once."
                price={sp ? inr(sp.pricePaise) : '—'}
                unit="one time"
                disabled={!!introBlocked}
                note={introBlocked ? 'You’ve ordered before, so this one isn’t available on your account.' : undefined}
              />
              {sortedPlans.map((p) => (
                <FreqRow
                  key={p.id}
                  id={p.id}
                  title={`Every ${p.interval_weeks} weeks`}
                  desc={`${p.packs_per_cycle} six-packs (${p.packs_per_cycle * 6} shots) delivered together every ${p.interval_weeks} weeks.`}
                  price={inr(p.price_paise + p.shipping_paise)}
                  unit={`every ${p.interval_weeks} weeks`}
                />
              ))}
            </div>

            <h2 className="mt-7 text-sm font-bold">3. Check delivery to your PIN code</h2>
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); checkPin(); }}>
              <input
                value={pin}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setPin(v);
                  setError(null);
                  // Checked as soon as all six digits are in, no extra click needed
                  if (v.length === 6) checkPin(v);
                  else setPinState({ s: 'idle' });
                }}
                inputMode="numeric"
                maxLength={6}
                placeholder="e.g. 560038"
                aria-label="PIN code"
                className="flex-1 rounded-lg border border-neutral-300 px-3 py-2.5 text-sm outline-none focus:border-neutral-800"
              />
              <button type="submit" className="rounded-lg border px-5 text-sm font-semibold" style={{ borderColor: ACCENT, color: ACCENT }}>
                {pinState.s === 'checking' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Check'}
              </button>
            </form>
            {pinState.s === 'ok' && <p className="mt-2 text-sm text-emerald-700 flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4" /> We deliver chilled to {pin}{pinState.city ? ` (${pinState.city})` : ''}.</p>}
            {pinState.s === 'no' && <p className="mt-2 text-sm text-red-700 flex items-center gap-1.5"><AlertCircle className="h-4 w-4" /> We don’t deliver to {pin} yet. We currently deliver chilled to Bengaluru PIN codes.</p>}
            {pinState.s === 'bad' && <p className="mt-2 text-sm text-red-700">Please enter a valid 6-digit PIN code.</p>}
            {(pinState.s === 'idle' || pinState.s === 'checking') && <p className="mt-2 text-sm text-neutral-600">We currently deliver chilled to Bengaluru PIN codes.</p>}

            {/* Your order */}
            <div className="mt-6 rounded-2xl border border-neutral-200 bg-neutral-50 p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Your order</p>
              <p className="mt-1.5 font-semibold">{pack.name} · {freq === 'intro' ? 'Introductory six-pack' : `Every ${plan?.interval_weeks} weeks`}</p>
              <p className="mt-1 text-sm text-neutral-600">
                {freq === 'intro'
                  ? `1 six-pack (${perFlavour(1)} shots), delivered once in a chilled box.`
                  : `${weeks} six-packs (${perFlavour(weeks)} shots), delivered in one chilled box every ${plan?.interval_weeks} weeks.`}
              </p>
              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-2xl font-bold">Price: {priceLabel}</p>
                <p className="text-xs text-neutral-500">Includes GST and delivery. No other charges.</p>
              </div>
              <p className="mt-2 text-xs text-neutral-600">
                {freq === 'intro'
                  ? 'One-time order for first-time customers. Nothing renews.'
                  : `Renews every ${plan?.interval_weeks} weeks until you cancel. Skip, pause or cancel in your account up to 48 hours before dispatch.`}
              </p>
              {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
              <button
                type="button"
                onClick={proceed}
                disabled={busy || !sp}
                className="mt-4 w-full rounded-full py-3.5 text-sm font-semibold text-white transition active:scale-[0.98] disabled:opacity-60 flex items-center justify-center gap-2"
                style={{ background: ACCENT }}
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {freq === 'intro' ? 'Buy now' : 'Subscribe'}
              </button>
              <p className="mt-3 text-sm text-neutral-600">
                Delivered chilled to Bengaluru PIN codes. See our{' '}
                <Link href="/refund-policy" className="underline" style={{ color: ACCENT }}>Refund Policy</Link> and{' '}
                <Link href="/terms" className="underline" style={{ color: ACCENT }}>Terms</Link>.
              </p>
            </div>
          </div>
        </div>

        {/* How subscriptions work */}
        <h2 className="mt-14 text-2xl font-bold">How subscriptions work</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {[
            ['01', 'Pick a pack and a plan', 'Every two or four weeks, with all six-packs arriving together in one chilled box.'],
            ['02', 'We remind you before each charge', 'You get a notice at least 24 hours before every renewal payment.'],
            ['03', 'Skip, pause or cancel anytime', 'From your account, up to 48 hours before the next dispatch. No fees.'],
          ].map(([n, t, d]) => (
            <div key={n} className="rounded-xl border border-neutral-200 p-4">
              <p className="text-xs font-bold text-brand-pink">{n}</p>
              <p className="mt-1 font-semibold">{t}</p>
              <p className="mt-1 text-sm text-neutral-600">{d}</p>
            </div>
          ))}
        </div>

        <div className="mt-12 mb-16 grid gap-8 md:grid-cols-3">
          <div>
            <h3 className="text-lg font-bold">What&apos;s inside</h3>
            {product?.ingredients ? (
              <div className="mt-2 text-sm text-neutral-700 space-y-2">
                <p>{product.ingredients}</p>
                {nutrition.length > 0 && (
                  <table className="w-full text-xs">
                    <caption className="text-left font-semibold text-neutral-800 mb-1">Nutrition per 75 ml shot</caption>
                    <tbody>
                      {nutrition.map(([k, v]) => (
                        <tr key={k} className="border-t border-neutral-100"><td className="py-1 capitalize">{k.replace(/_/g, ' ')}</td><td className="py-1 text-right">{String(v)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ) : (
              <p className="mt-2 text-sm text-neutral-600">Ingredients, allergen information and nutrition per 75 ml shot are printed on the pack label.</p>
            )}
          </div>
          <div>
            <h3 className="text-lg font-bold">Storage and delivery</h3>
            <p className="mt-2 text-sm text-neutral-700">
              Keep refrigerated at 2–8°C from delivery and drink before the best-before date. Check that the box is cold and intact at the door. Report any problem within 24 hours of delivery.
            </p>
          </div>
          <div>
            <h3 className="text-lg font-bold">Questions</h3>
            <div className="mt-2 divide-y divide-neutral-200 border-y border-neutral-200">
              {faqs.map((f, i) => (
                <div key={f.q}>
                  <button type="button" onClick={() => setOpenFaq(openFaq === i ? null : i)} aria-expanded={openFaq === i} className="w-full flex items-center justify-between gap-2 py-3 text-left text-sm font-semibold">
                    {f.q}
                    <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${openFaq === i ? 'rotate-180' : ''}`} />
                  </button>
                  {openFaq === i && <p className="pb-3 text-sm text-neutral-600">{f.a}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
