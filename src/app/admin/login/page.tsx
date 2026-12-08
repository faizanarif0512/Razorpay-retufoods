'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { Lock, Mail, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import '../../admin-ui.css';

export default function AdminLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('expired')) setError('You were signed out. Please sign in again.');
  }, []);
  // Two-step verification: 'none' → password step; 'code' → enter app code; 'setup' → link the app first
  const [step, setStep] = useState<'none' | 'code' | 'setup'>('none');
  const [code, setCode] = useState('');
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      // One automatic retry covers a server that is still waking up
      const send = () =>
        fetch('/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), password, code: step === 'none' ? undefined : code.trim() }),
        });
      let res = await send().catch(() => null);
      if (!res || res.status >= 500) res = await send();
      const data = await res.json().catch(() => null);
      if (data?.mfaSetup) {
        setSetup({ secret: data.secret, otpauthUrl: data.otpauthUrl });
        setStep('setup');
      } else if (data?.mfaRequired) {
        setStep('code');
      }
      if ((data?.mfaSetup || data?.mfaRequired) && !data?.error) {
        setCode('');
        setLoading(false);
        return;
      }
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || (res.status >= 500 ? 'The server is busy. Please try again.' : 'Authentication failed'));
      }

      // Full navigation so the new session cookie is used straight away
      window.location.replace('/admin');
    } catch (err: any) {
      setError(err.message || 'Login failed');
      setLoading(false);
    }
  };

  return (
    <div className="admin-ui min-h-[85vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-retu-border p-8 sm:p-10 shadow-xl space-y-6">
        
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="relative w-40 h-10 mx-auto">
            <Image
              src="/images/brand/retu-logo.png"
              alt="Retü Foods"
              fill
              className="object-contain"
            />
          </div>
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold text-retu-pink bg-retu-pink/10 border border-retu-pink/20 uppercase tracking-wider">
            Seller Administration
          </span>
          <h1 className="text-2xl font-black text-retu-charcoal">Admin Portal</h1>
          <p className="text-xs text-gray-500">Sign in to manage products, orders, inventory and payments</p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Admin Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                placeholder="admin@retufoods.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-retu-border rounded-xl text-xs text-retu-charcoal focus:bg-white focus:outline-none focus:border-retu-charcoal transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-retu-border rounded-xl text-xs text-retu-charcoal focus:bg-white focus:outline-none focus:border-retu-charcoal transition-colors"
              />
            </div>
          </div>

          {step !== 'none' && (
            <div className="space-y-3 rounded-2xl border border-retu-border bg-gray-50 p-4">
              <p className="flex items-center gap-2 text-xs font-bold text-retu-charcoal"><ShieldCheck className="w-4 h-4 text-retu-pink" /> Two-step verification</p>
              {step === 'setup' && setup && (
                <div className="space-y-2 text-[11px] text-gray-600">
                  <p>First time: add your admin account to an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password or similar).</p>
                  <ol className="list-decimal pl-4 space-y-1">
                    <li>In the app, choose <b>Add account → Enter a setup key</b> (or open the link below on your phone).</li>
                    <li>Account: <b>Retü Admin</b> · Key: <code className="select-all break-all rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-retu-charcoal">{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</code> · Time-based</li>
                    <li>Type the 6-digit code it shows below.</li>
                  </ol>
                  <a href={setup.otpauthUrl} className="underline text-retu-pink">Open in authenticator app (on phone)</a>
                </div>
              )}
              {step === 'code' && <p className="text-[11px] text-gray-600">Enter the 6-digit code from your authenticator app.</p>}
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                required
                maxLength={6}
                pattern="[0-9]{6}"
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                aria-label="6-digit code"
                className="w-full px-4 py-2.5 bg-white border border-retu-border rounded-xl text-center text-lg tracking-[0.4em] font-semibold text-retu-charcoal focus:outline-none focus:border-retu-charcoal"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-retu-charcoal text-white rounded-xl text-xs font-bold hover:bg-black transition-all shadow-md flex items-center justify-center gap-2 active:scale-98 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Authenticating...</span>
              </>
            ) : (
              <span>{step === 'none' ? 'Sign In to Dashboard' : step === 'setup' ? 'Turn on and sign in' : 'Verify and sign in'}</span>
            )}
          </button>
        </form>

      </div>
    </div>
  );
}
