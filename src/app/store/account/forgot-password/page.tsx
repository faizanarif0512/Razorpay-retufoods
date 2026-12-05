'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Mail, Loader2, AlertCircle, CheckCircle2, ArrowLeft, ArrowRight } from 'lucide-react';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('retu_reset_email');
      if (saved) setEmail(saved);
    } catch {}
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/customer/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not send the reset link');
      setSent(data.message);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-to-b from-retu-warm-white/70 via-white to-retu-warm-white/40 min-h-[90vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-6 bg-white p-8 sm:p-10 rounded-3xl border border-retu-border shadow-xl">
        <div className="text-center">
          <Link href="/store" className="inline-block relative w-36 h-10 mb-2 hover:opacity-90 transition-opacity">
            <Image src="/images/brand/retu-logo.png" alt="Retü Foods" fill priority className="object-contain" />
          </Link>
          <h1 className="text-2xl font-extrabold text-retu-charcoal tracking-tight mt-1">Forgot your password?</h1>
          <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
            Enter the email you use to sign in. We&apos;ll send a link to that inbox to set a new password.
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {sent ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{sent} The link expires in 1 hour.</span>
            </div>
            <button
              type="button"
              onClick={() => setSent('')}
              className="w-full py-3 px-4 border border-retu-border rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-50"
            >
              Send another link
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Email address</label>
              <div className="relative">
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-retu-border rounded-xl text-xs text-retu-charcoal focus:bg-white focus:outline-none focus:border-retu-charcoal transition-colors"
                />
                <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-4 bg-retu-charcoal hover:bg-black text-white rounded-xl text-xs font-bold tracking-wide transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? <><Loader2 className="w-4 h-4 animate-spin" /><span>Sending...</span></> : <><span>Send Reset Link</span><ArrowRight className="w-4 h-4" /></>}
            </button>
          </form>
        )}

        <div className="text-center">
          <Link href="/store/account/login" className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-retu-charcoal">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
