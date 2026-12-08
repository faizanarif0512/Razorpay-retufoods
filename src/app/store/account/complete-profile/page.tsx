'use client';

import MarketingOptIn from '@/components/store/MarketingOptIn';
import TermsAgree from '@/components/store/TermsAgree';
import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, AlertCircle, ArrowRight } from 'lucide-react';

// Shown after Google sign-in when the account has no mobile number or delivery address yet,
// so every customer has the same details as one who signed up with email or phone.

const inputCls =
  'w-full px-3.5 py-2.5 bg-gray-50 border border-retu-border rounded-lg text-sm text-retu-charcoal focus:bg-white focus:outline-none focus:border-retu-charcoal transition-colors';

function CompleteProfileForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get('next');
  const next = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/store/account/orders';

  const [loadingPage, setLoadingPage] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [hasAddress, setHasAddress] = useState(false);
  const [hasPhone, setHasPhone] = useState(false);
  const [pinNote, setPinNote] = useState<string | null>(null);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [termsOk, setTermsOk] = useState(false);
  const [f, setF] = useState({
    name: '',
    phone: '',
    address_line1: '',
    address_line2: '',
    city: '',
    state: '',
    postal_code: '',
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    (async () => {
      const me = await fetch('/api/customer/me').then((r) => r.json()).catch(() => null);
      if (!me?.authenticated) {
        router.replace(`/store/account/login?redirect=${encodeURIComponent('/store/account/complete-profile')}`);
        return;
      }
      const c = me.customer;
      const addr = await fetch('/api/customer/addresses').then((r) => r.json()).catch(() => null);
      const has = (addr?.addresses?.length || 0) > 0;
      const digits = String(c.phone || '').replace(/\D/g, '').slice(-10);
      const phoneSet = /^[6-9]\d{9}$/.test(digits) && digits !== '9999999999';
      if (phoneSet && has) {
        router.replace(next);
        return;
      }
      // Every field starts empty: the customer types their own details
      setEmail(c.email);
      setHasAddress(has);
      setHasPhone(phoneSet);
      if (phoneSet) setF((prev) => ({ ...prev, phone: digits }));
      setLoadingPage(false);
    })();
  }, [router, next]);

  // Fill city and state from the PIN code
  useEffect(() => {
    const pin = f.postal_code.trim();
    if (!/^\d{6}$/.test(pin)) {
      setPinNote(null);
      setF((prev) => (prev.city || prev.state ? { ...prev, city: '', state: '' } : prev));
      return;
    }
    let cancelled = false;
    fetch(`/api/pincode/${pin}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled || !d?.success) return;
        if (!d.valid) {
          setF((prev) => ({ ...prev, city: '', state: '' }));
          setPinNote('This PIN code doesn’t look right. Please check it.');
          return;
        }
        // Always follow the latest PIN, so changing it updates city and state too
        setF((prev) => ({ ...prev, city: d.city || '', state: d.state || '' }));
        setPinNote(d.serviceable ? null : 'We don’t deliver to this PIN code yet. You can still save it.');
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [f.postal_code]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const p = await fetch('/api/customer/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: f.name, phone: f.phone, accept_terms: termsOk }),
      }).then((r) => r.json());
      if (!p.success) throw new Error(p.error);
      if (marketingOptIn) {
        await fetch('/api/customer/marketing', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ optIn: true, source: 'google_signup' }),
        }).catch(() => {});
      }

      if (!hasAddress) {
        const a = await fetch('/api/customer/addresses', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            label: 'Home',
            name: f.name,
            phone: f.phone,
            address_line1: f.address_line1,
            address_line2: f.address_line2,
            city: f.city,
            state: f.state,
            postal_code: f.postal_code,
            is_default: true,
          }),
        }).then((r) => r.json());
        if (!a.success) throw new Error(a.error);
      }
      router.replace(next);
      router.refresh();
    } catch (err: any) {
      setError(err.message || 'Could not save your details');
      setSaving(false);
    }
  };

  if (loadingPage) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-b from-retu-warm-white/70 via-white to-retu-warm-white/40 min-h-[90vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-6 bg-white p-8 sm:p-10 rounded-3xl border border-retu-border shadow-xl">
        <div className="text-center">
          <Link href="/store" className="inline-block relative w-36 h-10 mb-2 hover:opacity-90 transition-opacity">
            <Image src="/images/brand/retu-logo.png" alt="Retü Foods" fill priority className="object-contain" />
          </Link>
          <h1 className="text-2xl font-extrabold text-retu-charcoal tracking-tight mt-1">Complete your profile</h1>
          <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto">
            Signed in as {email}. Add your {hasPhone ? 'delivery address' : hasAddress ? 'mobile number' : 'mobile number and delivery address'} so we can deliver your chilled orders.
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={submit} autoComplete="off" className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Full name</label>
            <input required value={f.name} onChange={set('name')} autoComplete="off" className={inputCls} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Mobile number</label>
            <div className="flex">
              <span className="px-3 py-2.5 bg-gray-100 border border-r-0 border-retu-border rounded-l-lg text-sm text-gray-600">+91</span>
              <input
                required
                inputMode="numeric"
                maxLength={10}
                pattern="[6-9][0-9]{9}"
                title="10-digit Indian mobile number"
                value={f.phone}
                readOnly={hasPhone}
                onChange={(e) => setF({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                autoComplete="off"
                className={`${inputCls} rounded-l-none ${hasPhone ? 'text-gray-500' : ''}`}
              />
            </div>
            <p className="mt-1 text-[11px] text-gray-500">
              {hasPhone
                ? 'This number is linked to your account and can’t be changed.'
                : 'Each mobile number can be linked to only one account, and can’t be changed later.'}
            </p>
          </div>

          {!hasAddress && (
            <>
              <p className="pt-2 text-xs font-bold uppercase tracking-wider text-gray-400">Delivery address</p>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">PIN code</label>
                <input
                  required
                  inputMode="numeric"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  value={f.postal_code}
                  onChange={(e) => setF({ ...f, postal_code: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                  autoComplete="off"
                  className={inputCls}
                />
                {pinNote && <p className="mt-1 text-[11px] text-amber-700">{pinNote}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Flat, house no., building</label>
                <input required value={f.address_line1} onChange={set('address_line1')} autoComplete="off" className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Area, street, landmark (optional)</label>
                <input value={f.address_line2} onChange={set('address_line2')} autoComplete="off" className={inputCls} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">City</label>
                  <input required value={f.city} onChange={set('city')} autoComplete="off" className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">State</label>
                  <input required value={f.state} onChange={set('state')} autoComplete="off" className={inputCls} />
                </div>
              </div>
            </>
          )}

          <TermsAgree checked={termsOk} onChange={setTermsOk} action="continuing" />
          <MarketingOptIn checked={marketingOptIn} onChange={setMarketingOptIn} />

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3.5 bg-retu-charcoal text-white rounded-xl text-xs font-bold hover:bg-black transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
            <span>{saving ? 'Saving…' : 'Save and continue'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}

export default function CompleteProfilePage() {
  return (
    <Suspense fallback={null}>
      <CompleteProfileForm />
    </Suspense>
  );
}
