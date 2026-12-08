'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Store, AlertTriangle, Package } from 'lucide-react';
import { PACKS, FLAVOURS } from '@/lib/packs';
import AdminTeamPanel from './AdminTeamPanel';
import { adminFetch, peekAdmin } from '@/lib/adminCache';

// Admin → Settings: site-wide switches
export default function AdminSettingsPanel() {
  const [comingSoon, setComingSoon] = useState<boolean | null>(() => {
    const c = peekAdmin('/api/admin/settings');
    return c?.success ? !!c.comingSoon : null;
  });
  const [packs, setPacks] = useState<any[] | null>(() => peekAdmin('/api/admin/settings')?.packs || null);
  const [packBusy, setPackBusy] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    adminFetch('/api/admin/settings')
      .then((d) => {
        setComingSoon(d.success ? !!d.comingSoon : false);
        if (d.success) setPacks(d.packs || []);
      })
      .catch(() => setComingSoon(false));
  }, []);

  async function toggle() {
    if (comingSoon === null) return;
    const next = !comingSoon;
    const ok = window.confirm(
      next
        ? 'Turn ON Coming Soon mode?\n\nThe public will see a "Coming soon" page instead of the shop, and nobody can order, subscribe or create an account. You (as admin) will still see the shop.'
        : 'Turn OFF Coming Soon mode?\n\nThe shop opens to everyone and customers can order and subscribe.'
    );
    if (!ok) return;
    // Optimistic: show the new state at once; undo it if the save fails
    setComingSoon(next);
    setMessage(next ? 'Coming Soon mode is ON. The shop is hidden from the public.' : 'Coming Soon mode is OFF. The shop is open.');
    setSaving(true);
    try {
      const d = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comingSoon: next }),
      }).then((r) => r.json());
      if (!d.success) throw new Error(d.error);
      setComingSoon(d.comingSoon);
    } catch (err: any) {
      setComingSoon(!next);
      setMessage(`Couldn’t save, so the switch was put back. ${err.message || ''}`.trim());
    } finally {
      setSaving(false);
    }
  }

  async function togglePack(p: any) {
    const next = !p.active;
    if (!window.confirm(next ? `Turn ON "${p.name}"?

Customers can order it and pick it for their subscription boxes${p.stock > 0 ? '' : ' once stock is added (it has none yet)'}.` : `Turn OFF "${p.name}"?

It shows as "Coming soon" and can't be ordered or picked for new boxes. Boxes already set to it fall back to the Lychee & Mango pack.`)) return;
    // Optimistic: flip the switch at once; undo it if the save fails
    setPacks((list) => (list || []).map((x) => (x.variantId === p.variantId ? { ...x, active: next } : x)));
    setMessage(`${p.name} is now ${next ? 'ON' : 'OFF'}.`);
    setPackBusy(p.variantId);
    try {
      const d = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packVariantId: p.variantId, active: next }),
      }).then((r) => r.json());
      if (!d.success) throw new Error(d.error);
      setPacks(d.packs);
    } catch (err: any) {
      setPacks((list) => (list || []).map((x) => (x.variantId === p.variantId ? { ...x, active: !next } : x)));
      setMessage(`Couldn’t save ${p.name}, so the switch was put back. ${err.message || ''}`.trim());
    } finally {
      setPackBusy(null);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="bg-white rounded-2xl border border-retu-border p-6 shadow-sm">
        <div className="flex items-start justify-between gap-6">
          <div className="flex items-start gap-3">
            <Store className="w-5 h-5 mt-0.5 text-retu-charcoal" />
            <div>
              <h3 className="text-sm font-bold text-retu-charcoal">Coming Soon mode</h3>
              <p className="mt-1 text-xs text-gray-600 leading-relaxed max-w-md">
                When on, every shop page (products, cart, checkout, subscribe, account) shows a “Coming soon” page with a
                link to the waitlist, and ordering, subscribing and sign-up are switched off. The brand pages stay
                visible. Signed-in admins still see the full shop for testing.
              </p>
            </div>
          </div>

          {comingSoon === null ? (
            <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
          ) : (
            <button
              type="button"
              role="switch"
              aria-checked={comingSoon}
              aria-label="Coming Soon mode"
              onClick={toggle}
              disabled={saving}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${
                comingSoon ? 'bg-brand-pink' : 'bg-gray-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  comingSoon ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          )}
        </div>

        {comingSoon !== null && (
          <p
            className={`mt-4 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${
              comingSoon ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'
            }`}
          >
            {comingSoon && <AlertTriangle className="w-4 h-4" />}
            {comingSoon ? 'ON: the shop is hidden from the public' : 'OFF: the shop is open to everyone'}
          </p>
        )}
        {message && <p className="mt-3 text-xs text-gray-600">{message}</p>}
      </div>

      <div className="bg-white rounded-2xl border border-retu-border p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <Package className="w-5 h-5 mt-0.5 text-retu-charcoal" />
          <div>
            <h3 className="text-sm font-bold text-retu-charcoal">Packs on sale</h3>
            <p className="mt-1 text-xs text-gray-600 leading-relaxed max-w-md">
              Switch a six-pack on to sell it on the product page and let subscribers pick it for any week of their box. A pack that’s
              on but has no stock still shows “Coming soon”. Add stock in Products or Batches.
            </p>
          </div>
        </div>
        <div className="mt-4 divide-y divide-retu-border">
          {!packs && <p className="py-3 text-xs text-gray-400 flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading packs…</p>}
          {packs?.map((p) => {
            const def = PACKS.find((x) => x.key === p.key);
            const live = p.active && p.stock > 0;
            return (
              <div key={p.key} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-retu-charcoal flex items-center gap-2">
                    {p.name}
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${live ? 'bg-emerald-50 text-emerald-700' : p.active ? 'bg-amber-50 text-amber-800' : 'bg-gray-100 text-gray-500'}`}>
                      {live ? 'On sale' : p.active ? 'On, no stock' : 'Coming soon'}
                    </span>
                  </p>
                  <p className="mt-1 flex items-center gap-2 text-[11px] text-gray-500">
                    <span className="flex gap-0.5">{def?.shots.map((f, i) => <span key={i} className="h-2 w-2 rounded-full" style={{ background: FLAVOURS[f].color }} />)}</span>
                    {p.contents} · Stock {p.stock}
                  </p>
                </div>
                {!p.exists ? (
                  <span className="text-[11px] text-gray-400">Not set up</span>
                ) : (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={p.active}
                    aria-label={`${p.name} on sale`}
                    onClick={() => togglePack(p)}
                    disabled={packBusy === p.variantId}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${p.active ? 'bg-brand-pink' : 'bg-gray-300'}`}
                  >
                    <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${p.active ? 'translate-x-6' : 'translate-x-1'}`} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <AdminTeamPanel />
    </div>
  );
}
