'use client';

import React, { useEffect, useState } from 'react';
import { ShieldCheck, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import '../../admin-ui.css';

// Opened from the one-time link the owner sends: links this person's authenticator app to the admin account.
export default function SetupAuthenticatorPage() {
  const [token, setToken] = useState('');
  const [info, setInfo] = useState<{ email: string; label: string; secret: string; otpauthUrl: string; expiresAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('token') || '';
    setToken(t);
    fetch(`/api/authenticator-setup?token=${encodeURIComponent(t)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => (d.success ? setInfo(d) : setError(d.error)))
      .catch(() => setError('Could not open this link. Please try again.'));
  }, []);

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const d = await fetch('/api/authenticator-setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, code }) }).then((r) => r.json());
      if (!d.success) throw new Error(d.error);
      setDone(true);
    } catch (err: any) {
      setError(err.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-ui min-h-[85vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-retu-border p-8 shadow-xl space-y-5">
        <div className="text-center space-y-1">
          <ShieldCheck className="w-8 h-8 mx-auto text-retu-pink" />
          <h1 className="text-xl font-black text-retu-charcoal">Link your authenticator</h1>
          {info && <p className="text-xs text-gray-500">For the admin account <b>{info.email}</b> · {info.label}</p>}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        {!info && !error && <p className="text-center text-xs text-gray-400 flex items-center justify-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Opening…</p>}

        {done ? (
          <div className="space-y-3 text-center">
            <p className="flex items-center justify-center gap-2 text-sm font-semibold text-emerald-700"><CheckCircle2 className="w-5 h-5" /> Linked</p>
            <p className="text-xs text-gray-600">Your app now gives the 6-digit codes for this account. Sign in with the account email, its password and a code from your app.</p>
            <a href="/admin/login" className="inline-block rounded-xl bg-retu-charcoal px-5 py-2.5 text-xs font-bold text-white">Go to admin sign-in</a>
          </div>
        ) : (
          info && (
            <form onSubmit={confirm} className="space-y-4">
              <ol className="list-decimal pl-4 space-y-1.5 text-xs text-gray-600">
                <li>Install an authenticator app (Google Authenticator, Microsoft Authenticator or similar).</li>
                <li>Choose <b>Add account → Enter a setup key</b>, or open the link below on your phone.</li>
                <li>
                  Account: <b>Retü Admin</b> · Key:{' '}
                  <code className="select-all break-all rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] text-retu-charcoal">{info.secret.replace(/(.{4})/g, '$1 ').trim()}</code> · Time-based
                </li>
                <li>Enter the 6-digit code it shows.</li>
              </ol>
              <a href={info.otpauthUrl} className="block text-xs underline text-retu-pink">Open in authenticator app (on phone)</a>
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                maxLength={6}
                pattern="[0-9]{6}"
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                aria-label="6-digit code"
                className="w-full px-4 py-2.5 bg-gray-50 border border-retu-border rounded-xl text-center text-lg tracking-[0.4em] font-semibold focus:outline-none focus:border-retu-charcoal"
              />
              <button type="submit" disabled={busy || code.length !== 6} className="w-full py-3 bg-retu-charcoal text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} Link this authenticator
              </button>
              <p className="text-[11px] text-gray-400 text-center">This link works once and expires {new Date(info.expiresAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}. Don’t share it or the key.</p>
            </form>
          )
        )}
      </div>
    </div>
  );
}
