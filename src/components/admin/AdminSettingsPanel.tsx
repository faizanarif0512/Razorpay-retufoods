'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Store, AlertTriangle } from 'lucide-react';
import { adminFetch, peekAdmin } from '@/lib/adminCache';

// Admin → Settings: site-wide switches
export default function AdminSettingsPanel() {
  const [comingSoon, setComingSoon] = useState<boolean | null>(() => {
    const c = peekAdmin('/api/admin/settings');
    return c?.success ? !!c.comingSoon : null;
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    adminFetch('/api/admin/settings')
      .then((d) => setComingSoon(d.success ? !!d.comingSoon : false))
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
    setSaving(true);
    setMessage(null);
    try {
      const d = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comingSoon: next }),
      }).then((r) => r.json());
      if (!d.success) throw new Error(d.error);
      setComingSoon(d.comingSoon);
      setMessage(d.comingSoon ? 'Coming Soon mode is ON. The shop is hidden from the public.' : 'Coming Soon mode is OFF. The shop is open.');
    } catch (err: any) {
      setMessage(err.message || 'Could not save the setting');
    } finally {
      setSaving(false);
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
    </div>
  );
}
