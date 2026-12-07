'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Loader2, X } from 'lucide-react';
import { INDIAN_STATES } from '@/lib/pincodeClient';

// Order export: pick a date range and filters, download CSV or Excel.
const istToday = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() + 330 * 60000 - n * 86400000).toISOString().slice(0, 10);

const PRESETS: { label: string; payment: string; fulfilment: string; cancellation: string }[] = [
  { label: 'All orders', payment: 'all', fulfilment: 'all', cancellation: 'all' },
  { label: 'Paid', payment: 'paid', fulfilment: 'all', cancellation: 'all' },
  { label: 'Pending payment', payment: 'pending', fulfilment: 'all', cancellation: 'all' },
  { label: 'Confirmed', payment: 'paid', fulfilment: 'confirmed', cancellation: 'all' },
  { label: 'To dispatch', payment: 'paid', fulfilment: 'processing', cancellation: 'all' },
  { label: 'Shipped', payment: 'paid', fulfilment: 'shipped', cancellation: 'all' },
  { label: 'Delivered', payment: 'paid', fulfilment: 'delivered', cancellation: 'all' },
  { label: 'Cancelled', payment: 'all', fulfilment: 'cancelled', cancellation: 'all' },
  { label: 'Cancellation requests', payment: 'all', fulfilment: 'all', cancellation: 'requested' },
];

const field = 'w-full px-3 py-2 bg-gray-50 border border-retu-border rounded-lg text-xs focus:bg-white focus:outline-none';
const lab = 'block text-[11px] font-semibold text-gray-500 mb-1';

export default function OrderExportModal({ onClose }: { onClose: () => void }) {
  const [from, setFrom] = useState(daysAgo(29));
  const [to, setTo] = useState(istToday());
  const [payment, setPayment] = useState('all');
  const [fulfilment, setFulfilment] = useState('all');
  const [cancellation, setCancellation] = useState('all');
  const [type, setType] = useState('all');
  const [state, setState] = useState('all');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [busy, setBusy] = useState<'csv' | 'xlsx' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const preset = PRESETS.find((p) => p.payment === payment && p.fulfilment === fulfilment && p.cancellation === cancellation)?.label;

  const download = async (format: 'csv' | 'xlsx') => {
    setError(null);
    if (!from || !to || from > to) return setError('From date must be on or before To date.');
    setBusy(format);
    try {
      const params = new URLSearchParams({ from, to, format, payment, fulfilment, cancellation, type, state, city, pincode });
      const res = await fetch(`/api/admin/orders/export?${params}`);
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        throw new Error(j?.error || 'Export failed');
      }
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || `retu-orders.${format}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      setError(e.message || 'Export failed');
    } finally {
      setBusy(null);
    }
  };

  if (!mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/40" onClick={onClose}>
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-white rounded-2xl border border-retu-border shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Export orders">
        <div className="flex items-center justify-between px-5 py-4 border-b border-retu-border">
          <div>
            <h3 className="font-bold text-gray-900">Export orders</h3>
            <p className="text-[11px] text-gray-500">Dates are India time and include both days.</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100" aria-label="Close"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-5 space-y-5">
          <div>
            <p className={lab}>Date range</p>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-[11px] text-gray-500">From<input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className={`${field} mt-1`} /></label>
              <label className="text-[11px] text-gray-500">To<input type="date" value={to} min={from} max={istToday()} onChange={(e) => setTo(e.target.value)} className={`${field} mt-1`} /></label>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {[['Today', 0], ['7 days', 6], ['30 days', 29], ['90 days', 89], ['1 year', 364]].map(([l, n]) => (
                <button key={l} type="button" onClick={() => { setFrom(daysAgo(n as number)); setTo(istToday()); }} className="px-2.5 py-1 rounded-full border border-retu-border text-[11px] text-gray-600 hover:border-retu-pink hover:text-retu-pink">{l}</button>
              ))}
            </div>
          </div>

          <div>
            <p className={lab}>Which orders</p>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button key={p.label} type="button"
                  onClick={() => { setPayment(p.payment); setFulfilment(p.fulfilment); setCancellation(p.cancellation); }}
                  className={`px-2.5 py-1 rounded-full border text-[11px] ${preset === p.label ? 'bg-retu-pink border-retu-pink text-white' : 'border-retu-border text-gray-600 hover:border-retu-pink hover:text-retu-pink'}`}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <label><span className={lab}>Payment</span>
              <select value={payment} onChange={(e) => setPayment(e.target.value)} className={field}>
                <option value="all">Any</option><option value="paid">Paid</option><option value="pending">Pending</option><option value="failed">Failed</option><option value="refunded">Refunded</option>
              </select>
            </label>
            <label><span className={lab}>Fulfilment</span>
              <select value={fulfilment} onChange={(e) => setFulfilment(e.target.value)} className={field}>
                <option value="all">Any</option><option value="pending">Pending</option><option value="confirmed">Confirmed</option><option value="processing">Processing</option><option value="shipped">Shipped</option><option value="delivered">Delivered</option><option value="cancelled">Cancelled</option>
              </select>
            </label>
            <label><span className={lab}>Order type</span>
              <select value={type} onChange={(e) => setType(e.target.value)} className={field}>
                <option value="all">Any</option><option value="one_time">One-time</option><option value="trial">Trial</option><option value="subscription">Subscription</option>
              </select>
            </label>
            <label><span className={lab}>Cancellation</span>
              <select value={cancellation} onChange={(e) => setCancellation(e.target.value)} className={field}>
                <option value="all">Any</option><option value="any">Any request</option><option value="requested">Requested</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
              </select>
            </label>
            <label className="sm:col-span-2"><span className={lab}>State</span>
              <select value={state} onChange={(e) => setState(e.target.value)} className={field}>
                <option value="all">All states</option>
                {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label><span className={lab}>City</span><input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Any" className={field} /></label>
            <label><span className={lab}>PIN code (or start)</span><input value={pincode} inputMode="numeric" maxLength={6} onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))} placeholder="e.g. 110 or 110001" className={field} /></label>
          </div>

          <p className="text-[11px] text-gray-500">Excel includes extra sheets: items, and breakdowns by state, city, PIN code, status, order type and product. CSV is the orders sheet only.</p>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>

        <div className="flex flex-col sm:flex-row gap-2 justify-end px-5 py-4 border-t border-retu-border">
          <button type="button" disabled={!!busy} onClick={() => download('csv')} className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-retu-border text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60">
            {busy === 'csv' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Download CSV
          </button>
          <button type="button" disabled={!!busy} onClick={() => download('xlsx')} className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-retu-pink text-white text-xs font-semibold hover:opacity-90 disabled:opacity-60">
            {busy === 'xlsx' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Download Excel
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
