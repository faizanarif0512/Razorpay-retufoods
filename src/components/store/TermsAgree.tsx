'use client';

import React from 'react';
import Link from 'next/link';

// Required consent checkbox (DPDP): 18+ and agreement to the Terms, Refund Policy and Privacy Policy.
// Native `required` stops the form until it is ticked; the server also refuses without it.
export default function TermsAgree({ checked, onChange, action = 'continuing' }: { checked: boolean; onChange: (v: boolean) => void; action?: string }) {
  return (
    <label className="flex items-start gap-2.5 cursor-pointer select-none text-xs text-gray-700">
      <input
        type="checkbox"
        required
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 accent-[#EE1745]"
      />
      <span>
        I am 18 or older and agree to the{' '}
        <Link href="/terms" target="_blank" className="underline">Terms of Service</Link>,{' '}
        <Link href="/refund-policy" target="_blank" className="underline">Refund Policy</Link> and{' '}
        <Link href="/privacy-policy" target="_blank" className="underline">Privacy Policy</Link>
        {action ? ` by ${action}` : ''}. <span className="text-gray-400">(required)</span>
      </span>
    </label>
  );
}
