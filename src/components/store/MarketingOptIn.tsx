'use client';

import React from 'react';

// Marketing consent checkbox. Always unticked by default: consent must be an active choice.
export const MARKETING_OPT_IN_TEXT =
  'Send me Retü offers, new flavours and gut-health tips by email. I can unsubscribe at any time.';

export default function MarketingOptIn({ checked, onChange, className = '' }: { checked: boolean; onChange: (v: boolean) => void; className?: string }) {
  return (
    <label className={`flex items-start gap-2.5 cursor-pointer select-none text-xs text-gray-600 ${className}`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 accent-[#EE1745]"
      />
      <span>{MARKETING_OPT_IN_TEXT}</span>
    </label>
  );
}
