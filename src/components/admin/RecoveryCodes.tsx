'use client';

import React, { useState } from 'react';
import { KeyRound, Copy, Download, Check } from 'lucide-react';

// Shows freshly created recovery codes once, with copy and download. The server keeps only hashes,
// so these can't be shown again; new ones can be created from Settings → Team.
export default function RecoveryCodes({ codes, email, onDone, doneLabel = 'I’ve saved these codes' }: { codes: string[]; email: string; onDone: () => void; doneLabel?: string }) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const text = `Retü Admin recovery codes for ${email}\nEach code works once. Keep them somewhere safe and private.\n\n${codes.join('\n')}\n`;

  const copy = () =>
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `retu-admin-recovery-codes-${email.split('@')[0]}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3 rounded-2xl border border-retu-pink/30 bg-[#FDF1F3] p-4">
      <p className="flex items-center gap-2 text-xs font-bold text-retu-charcoal"><KeyRound className="w-4 h-4 text-retu-pink" /> Your recovery codes</p>
      <p className="text-[11px] text-gray-700">
        If you lose your phone, sign in with one of these instead of the 6-digit code. Each works <b>once</b>. Save them now: they won’t be shown again.
      </p>
      <ul className="grid grid-cols-2 gap-1.5 rounded-xl bg-white p-3 font-mono text-[13px] font-semibold tracking-wider text-retu-charcoal">
        {codes.map((c) => (
          <li key={c} className="select-all text-center">{c}</li>
        ))}
      </ul>
      <div className="flex gap-2">
        <button type="button" onClick={copy} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-retu-border bg-white py-2 text-[11px] font-semibold active:scale-[0.98]">
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />} {copied ? 'Copied' : 'Copy'}
        </button>
        <button type="button" onClick={download} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-retu-border bg-white py-2 text-[11px] font-semibold active:scale-[0.98]">
          <Download className="w-3.5 h-3.5" /> Download
        </button>
      </div>
      <label className="flex items-start gap-2 text-[11px] text-gray-700">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="mt-0.5 accent-[#EE1745]" />
        I’ve saved these somewhere safe (not only on this computer).
      </label>
      <button type="button" disabled={!saved} onClick={onDone} className="w-full rounded-xl bg-retu-charcoal py-2.5 text-xs font-bold text-white disabled:opacity-40">
        {doneLabel}
      </button>
    </div>
  );
}
