'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Mail, Plus, Save, Send, Trash2, Users, FlaskConical, CheckCircle2, AlertTriangle } from 'lucide-react';
import { adminFetch, peekAdmin } from '@/lib/adminCache';
import { renderCampaign } from '@/lib/marketingTemplate';

// Admin → Marketing: write a campaign, preview it, send a test, then send to opted-in customers.
const URL_ = '/api/admin/marketing';
const EMPTY = { id: '', subject: '', preheader: '', heading: '', body: '', cta_label: 'Shop now', cta_url: 'https://retu-store.vercel.app/store', status: 'draft' };
const field = 'w-full px-3 py-2 bg-gray-50 border border-retu-border rounded-lg text-xs focus:bg-white focus:outline-none';
const lab = 'block text-[11px] font-semibold text-gray-500 mb-1';

export default function AdminMarketingPanel({ adminEmail }: { adminEmail: string }) {
  const cached = peekAdmin(URL_);
  const [data, setData] = useState<any>(cached || null);
  const [draft, setDraft] = useState<any>(EMPTY);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testTo, setTestTo] = useState(adminEmail);

  const [loadErr, setLoadErr] = useState<string | null>(null);
  const load = () =>
    adminFetch(URL_)
      .then((d) => (d.success ? (setData(d), setLoadErr(null)) : setLoadErr(d.error || 'Could not load campaigns')))
      .catch(() => setLoadErr('Could not load campaigns'));
  useEffect(() => {
    load();
  }, []);

  const post = async (body: any) => {
    const res = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => null);
    if (!res.ok || !d?.success) throw new Error(d?.error || 'Something went wrong');
    return d;
  };

  const run = async (label: string, fn: () => Promise<string | void>) => {
    setBusy(label);
    setMsg(null);
    try {
      const text = await fn();
      if (text) setMsg({ ok: true, text });
      await load();
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(null);
    }
  };

  const save = () =>
    run('save', async () => {
      const d = await post({ action: 'save', campaign: { ...draft, id: draft.id || undefined } });
      setDraft(d.campaign);
      return 'Draft saved.';
    });

  const ensureSaved = async () => {
    const d = await post({ action: 'save', campaign: { ...draft, id: draft.id || undefined } });
    setDraft(d.campaign);
    return d.campaign.id as string;
  };

  const test = () =>
    run('test', async () => {
      const id = await ensureSaved();
      await post({ action: 'test', id, to: testTo });
      return `Test sent to ${testTo}. Check the inbox (and spam).`;
    });

  const send = () =>
    run('send', async () => {
      const n = data?.audience?.subscribed ?? 0;
      if (!n) throw new Error('No customers have opted in yet.');
      const typed = window.prompt(`Send "${draft.subject}" to ${n} subscribed customer${n === 1 ? '' : 's'}?\n\nThis can't be undone. Type SEND to confirm.`);
      if (typed !== 'SEND') return;
      const id = await ensureSaved();
      const d = await post({ action: 'send', id, confirm: 'SEND' });
      setDraft(d.campaign);
      return `Sent to ${d.campaign.sent_count} of ${d.campaign.recipients}${d.campaign.failed_count ? ` (${d.campaign.failed_count} failed)` : ''}.`;
    });

  const remove = (id: string) =>
    run('delete', async () => {
      if (!window.confirm('Delete this draft?')) return;
      await post({ action: 'delete', id });
      if (draft.id === id) setDraft(EMPTY);
      return 'Draft deleted.';
    });

  const preview = useMemo(() => renderCampaign(draft, { name: 'Asha Rao', unsubscribe: '#' }), [draft]);
  const locked = draft.status !== 'draft';
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft((d: any) => ({ ...d, [k]: e.target.value }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 bg-white rounded-2xl border border-retu-border">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> Subscribed</p>
          <p className="text-2xl font-bold mt-1">{data ? data.audience.subscribed : '—'}</p>
          <p className="text-[11px] text-gray-500">of {data ? data.audience.customers : '—'} customers opted in</p>
        </div>
        <div className="p-5 bg-white rounded-2xl border border-retu-border">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" /> Sending through</p>
          <p className="text-lg font-bold mt-1">{data ? data.provider : '—'}</p>
          <p className="text-[11px] text-gray-500">Switches to Resend once it’s connected</p>
        </div>
        <div className="p-5 bg-white rounded-2xl border border-retu-border">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">Campaigns</p>
          <p className="text-2xl font-bold mt-1">{data ? data.campaigns.length : '—'}</p>
          <p className="text-[11px] text-gray-500">{data ? data.campaigns.filter((c: any) => c.status === 'sent').length : 0} sent</p>
        </div>
      </div>

      {msg && (
        <div className={`p-3 rounded-xl text-xs flex items-center gap-2 ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
          {msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />} {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[260px_minmax(0,1fr)_minmax(0,1fr)] gap-4 items-start">
        {/* Campaign list */}
        <div className="bg-white rounded-2xl border border-retu-border p-3 space-y-1">
          <button onClick={() => { setDraft(EMPTY); setMsg(null); }} className="w-full flex items-center gap-1.5 px-3 py-2 rounded-lg bg-retu-pink text-white text-xs font-semibold">
            <Plus className="w-3.5 h-3.5" /> New campaign
          </button>
          {!data && !loadErr && <p className="p-3 text-xs text-gray-400 flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…</p>}
          {!data && loadErr && <p className="p-3 text-xs text-red-600">{loadErr}</p>}
          {data?.campaigns.map((c: any) => (
            <div key={c.id} className={`group flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer ${draft.id === c.id ? 'bg-pink-50' : 'hover:bg-gray-50'}`} onClick={() => { setDraft(c); setMsg(null); }}>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold truncate">{c.subject || 'Untitled draft'}</p>
                <p className="text-[10px] text-gray-500">
                  {c.status === 'sent' ? `Sent ${new Date(c.sent_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })} · ${c.sent_count}/${c.recipients}` : c.status === 'sending' ? 'Sending…' : 'Draft'}
                </p>
              </div>
              {c.status === 'draft' && (
                <button onClick={(e) => { e.stopPropagation(); remove(c.id); }} className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-600" aria-label="Delete draft">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
          {data && !data.campaigns.length && <p className="p-3 text-[11px] text-gray-400">No campaigns yet.</p>}
        </div>

        {/* Editor */}
        <div className="bg-white rounded-2xl border border-retu-border p-5 space-y-3">
          {locked && <p className="text-[11px] p-2 rounded-lg bg-gray-50 text-gray-600">This campaign was sent and can’t be edited. Start a new one to send again.</p>}
          <label className="block"><span className={lab}>Subject *</span><input className={field} value={draft.subject} onChange={set('subject')} disabled={locked} maxLength={150} placeholder="e.g. New: Lychee is back, {{name}}" /></label>
          <label className="block"><span className={lab}>Preview text (shown after the subject in the inbox)</span><input className={field} value={draft.preheader} onChange={set('preheader')} disabled={locked} maxLength={150} /></label>
          <label className="block"><span className={lab}>Heading</span><input className={field} value={draft.heading} onChange={set('heading')} disabled={locked} maxLength={150} /></label>
          <label className="block"><span className={lab}>Message * <span className="font-normal">(blank line = new paragraph, **bold**, {'{{name}}'} = first name)</span></span>
            <textarea className={`${field} min-h-[180px]`} value={draft.body} onChange={set('body')} disabled={locked} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className={lab}>Button text</span><input className={field} value={draft.cta_label} onChange={set('cta_label')} disabled={locked} maxLength={40} /></label>
            <label className="block"><span className={lab}>Button link</span><input className={field} value={draft.cta_url} onChange={set('cta_url')} disabled={locked} placeholder="https://" /></label>
          </div>

          {!locked && (
            <div className="pt-2 space-y-3 border-t border-retu-border">
              <div className="flex flex-wrap gap-2">
                <button onClick={save} disabled={!!busy} className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-retu-border text-xs font-semibold hover:bg-gray-50 disabled:opacity-60">
                  {busy === 'save' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save draft
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input className={`${field} max-w-[240px]`} value={testTo} onChange={(e) => setTestTo(e.target.value)} type="email" aria-label="Test email address" />
                <button onClick={test} disabled={!!busy || !draft.subject || !draft.body} className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-retu-border text-xs font-semibold hover:bg-gray-50 disabled:opacity-60">
                  {busy === 'test' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FlaskConical className="w-3.5 h-3.5" />} Send test
                </button>
              </div>
              <button onClick={send} disabled={!!busy || !draft.subject || !draft.body} className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-retu-pink text-white text-xs font-semibold hover:opacity-90 disabled:opacity-60">
                {busy === 'send' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Send to {data?.audience?.subscribed ?? 0} subscribed customer{data?.audience?.subscribed === 1 ? '' : 's'}
              </button>
              <p className="text-[10px] text-gray-500">Only customers who ticked the opt-in get it. Every email has an unsubscribe link. Gmail SMTP allows about 500 emails a day, so large lists should wait for Resend.</p>
            </div>
          )}
        </div>

        {/* Preview */}
        <div className="bg-white rounded-2xl border border-retu-border overflow-hidden">
          <div className="px-4 py-2.5 border-b border-retu-border text-[11px] text-gray-500">
            <p><strong className="text-gray-800">{preview.subject || 'Subject'}</strong></p>
            <p className="truncate">{draft.preheader || 'Preview text'}</p>
          </div>
          <iframe title="Email preview" srcDoc={preview.html} sandbox="" className="w-full h-[560px] bg-white" />
        </div>
      </div>
    </div>
  );
}
