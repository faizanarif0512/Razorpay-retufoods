'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, Loader2, AlertCircle, CheckCircle2, Eye, EyeOff, ArrowLeft } from 'lucide-react';

function ResetPasswordForm() {
  const router = useRouter();
  const token = useSearchParams().get('token') || '';
  const [checking, setChecking] = useState(true);
  const [accountEmail, setAccountEmail] = useState('');
  const [linkError, setLinkError] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) {
      setLinkError('This reset link is incomplete. Please open the link from your email again.');
      setChecking(false);
      return;
    }
    fetch(`/api/customer/reset-password?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((d) => (d.success ? setAccountEmail(d.email) : setLinkError(d.error)))
      .catch(() => setLinkError('Could not check the reset link. Please try again.'))
      .finally(() => setChecking(false));
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) return setError('Password must be at least 6 characters');
    if (password !== confirm) return setError('The two passwords do not match');
    setLoading(true);
    try {
      const res = await fetch('/api/customer/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password, confirmPassword: confirm }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not reset the password');
      setDone(true);
      setTimeout(() => router.push('/store/account'), 2500);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const field = (value: string, set: (v: string) => void, label: string, placeholder: string) => (
    <div>
      <label className="block text-xs font-semibold text-gray-700 mb-1">{label}</label>
      <div className="relative">
        <input
          type={show ? 'text' : 'password'}
          required
          minLength={6}
          autoComplete="new-password"
          placeholder={placeholder}
          value={value}
          onChange={(e) => set(e.target.value)}
          className="w-full pl-10 pr-10 py-3 bg-gray-50 border border-retu-border rounded-xl text-xs text-retu-charcoal focus:bg-white focus:outline-none focus:border-retu-charcoal transition-colors"
        />
        <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <button type="button" onClick={() => setShow(!show)} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );

  return (
    <div className="max-w-md w-full space-y-6 bg-white p-8 sm:p-10 rounded-3xl border border-retu-border shadow-xl">
      <div className="text-center">
        <Link href="/store" className="inline-block relative w-36 h-10 mb-2 hover:opacity-90 transition-opacity">
          <Image src="/images/brand/retu-logo.png" alt="Retü Foods" fill priority className="object-contain" />
        </Link>
        <h1 className="text-2xl font-extrabold text-retu-charcoal tracking-tight mt-1">Set a new password</h1>
        {accountEmail && <p className="text-xs text-gray-500 mt-1">For <strong>{accountEmail}</strong></p>}
      </div>

      {checking ? (
        <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
      ) : linkError ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{linkError}</span>
          </div>
          <Link href="/store/account/forgot-password" className="block w-full text-center py-3.5 px-4 bg-retu-charcoal hover:bg-black text-white rounded-xl text-xs font-bold">
            Request a new link
          </Link>
        </div>
      ) : done ? (
        <div className="flex items-start gap-2 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Your password has been updated and you are signed in. Other devices have been signed out. Taking you to your account…</span>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {field(password, setPassword, 'New password', 'At least 6 characters')}
          {field(confirm, setConfirm, 'Confirm new password', 'Type it again')}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-4 bg-retu-charcoal hover:bg-black text-white rounded-xl text-xs font-bold tracking-wide transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? <><Loader2 className="w-4 h-4 animate-spin" /><span>Updating...</span></> : <span>Update Password</span>}
          </button>
        </form>
      )}

      <div className="text-center">
        <Link href="/store/account/login" className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-retu-charcoal">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to sign in
        </Link>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="bg-gradient-to-b from-retu-warm-white/70 via-white to-retu-warm-white/40 min-h-[90vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <Suspense fallback={<Loader2 className="w-6 h-6 animate-spin text-gray-400" />}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
