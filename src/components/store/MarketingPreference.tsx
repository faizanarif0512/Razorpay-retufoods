'use client';

import React, { useEffect, useState } from 'react';
import { Mail, Loader2 } from 'lucide-react';

// Account page switch for marketing emails (order emails are not affected)
export default function MarketingPreference() {
  const [optIn, setOptIn] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/customer/marketing')
      .then((r) => r.json())
      .then((d) => setOptIn(d.success ? !!d.optIn : false))
      .catch(() => setOptIn(false));
  }, []);

  const toggle = async () => {
    if (optIn === null) return;
    const next = !optIn;
    setSaving(true);
    setMsg(null);
    try {
      const d = await fetch('/api/customer/marketing', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ optIn: next, source: 'account' }),
      }).then((r) => r.json());
      if (!d.success) throw new Error();
      setOptIn(next);
      setMsg(next ? 'You’ll get offers and news by email.' : 'Marketing emails turned off.');
    } catch {
      setMsg('Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div id="privacy" className="bg-white p-6 rounded-2xl border border-retu-border shadow-sm sm:col-span-2 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-pink-50 text-retu-pink flex items-center justify-center shrink-0">
          <Mail className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-retu-charcoal">Offers &amp; news by email</h3>
          <p className="text-xs text-gray-500 mt-1">New flavours, offers and gut-health tips. Order and delivery emails always arrive.</p>
          {msg && <p className="text-xs text-gray-600 mt-1">{msg}</p>}
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={!!optIn}
        aria-label="Marketing emails"
        disabled={optIn === null || saving}
        onClick={toggle}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60 ${optIn ? 'bg-retu-pink' : 'bg-gray-300'}`}
      >
        {saving ? (
          <Loader2 className="absolute inset-0 m-auto h-4 w-4 animate-spin text-white" />
        ) : (
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${optIn ? 'left-6' : 'left-1'}`} />
        )}
      </button>
    </div>
  );
}
