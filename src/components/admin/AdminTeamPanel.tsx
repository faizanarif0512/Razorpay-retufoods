'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Users, ShieldCheck, ShieldAlert, History, UserPlus } from 'lucide-react';

// Owner only: admin accounts (Owner = master control, Operations = orders and inventory) and the activity log.
const field = 'w-full px-3 py-2 bg-gray-50 border border-retu-border rounded-lg text-xs focus:bg-white focus:outline-none';
const btn = 'px-2.5 py-1 rounded-lg border border-retu-border text-[11px] font-semibold hover:bg-gray-50 active:scale-[0.97] transition disabled:opacity-50';
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata',  day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');

export default function AdminTeamPanel() {
  const [admins, setAdmins] = useState<any[] | null>(null);
  const [you, setYou] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [form, setForm] = useState({ email: 'ops@retufoods.com', name: 'Operations', role: 'ops', password: '', confirm: '' });
  const [pwFor, setPwFor] = useState<string | null>(null);
  const [newPw, setNewPw] = useState('');
  const [log, setLog] = useState<any[] | null>(null);
  const [invite, setInvite] = useState<{ adminId: string; link: string; expiresAt: string } | null>(null);

  // New authenticator for another person or device: the owner gets a one-time setup link to send them
  const addAuthenticator = async (a: any) => {
    const label = window.prompt(`Name this authenticator for ${a.email} (for example "Ravi's phone"):`);
    if (!label || !label.trim()) return;
    setBusy(a.id + 'add');
    setMsg(null);
    try {
      const d = await fetch('/api/admin/team', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: a.id, action: 'add_authenticator', label: label.trim() }) }).then((r) => r.json());
      if (!d.success) throw new Error(d.error);
      setAdmins(d.admins);
      setInvite({ adminId: a.id, link: d.link, expiresAt: d.expiresAt });
      loadLog();
    } catch (e: any) {
      setMsg({ ok: false, text: e.message || 'Could not create the setup link' });
    } finally {
      setBusy(null);
    }
  };

  const load = () =>
    fetch('/api/admin/team', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setAdmins(d.admins);
          setYou(d.you);
        } else setMsg({ ok: false, text: d.error });
      });
  const loadLog = () =>
    fetch('/api/admin/audit', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => d.success && setLog(d.entries));
  useEffect(() => {
    load();
    loadLog();
  }, []);

  const call = async (key: string, method: 'POST' | 'PATCH', body: any, ok: string) => {
    setBusy(key);
    setMsg(null);
    try {
      const d = await fetch('/api/admin/team', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
      if (!d.success) throw new Error(d.error);
      setAdmins(d.admins);
      setMsg({ ok: true, text: ok });
      loadLog();
      return true;
    } catch (e: any) {
      setMsg({ ok: false, text: e.message || 'Something went wrong' });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirm) return setMsg({ ok: false, text: 'The two passwords don’t match.' });
    const done = await call('create', 'POST', form, `Account created for ${form.email}. They set up two-step verification at their first sign-in.`);
    if (done) setForm({ email: '', name: '', role: 'ops', password: '', confirm: '' });
  };

  return (
    <>
      <div className="bg-white rounded-2xl border border-retu-border p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <Users className="w-5 h-5 mt-0.5 text-retu-charcoal" />
          <div>
            <h3 className="text-sm font-bold text-retu-charcoal">Team</h3>
            <p className="mt-1 text-xs text-gray-600 leading-relaxed max-w-md">
              <b>Owner</b>: master control of the whole dashboard. <b>Operations</b>: orders, fulfilment, subscriptions (view), stock and batches; no revenue,
              refunds, prices, marketing, delivery areas or settings. Every admin uses two-step verification.
            </p>
          </div>
        </div>

        {msg && <p className={`mt-3 rounded-lg p-2.5 text-xs ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}

        <div className="mt-4 divide-y divide-retu-border">
          {!admins && <p className="py-3 text-xs text-gray-400 flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…</p>}
          {admins?.map((a) => (
            <div key={a.id} className="py-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-retu-charcoal flex flex-wrap items-center gap-2">
                    {a.email}
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${a.role === 'owner' ? 'bg-pink-50 text-retu-pink' : 'bg-gray-100 text-gray-700'}`}>{a.role === 'owner' ? 'Owner' : 'Operations'}</span>
                    {!a.is_active && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">Deactivated</span>}
                    {a.id === you && <span className="text-[10px] text-gray-400">(you)</span>}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px] text-gray-500">
                    <span className="flex items-center gap-1">{a.totp_enabled ? <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> : <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />}{a.totp_enabled ? 'Two-step on' : 'Two-step set up at next sign-in'}</span>
                    <span>Last sign-in {when(a.last_login_at)}</span>
                    <span>{a.active_sessions} active session{a.active_sessions === 1 ? '' : 's'}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button className={btn} disabled={!!busy} onClick={() => window.confirm(a.id === you ? 'Sign out of your other devices? This one stays signed in.' : `Sign ${a.email} out of every device?`) && call(a.id + 'so', 'PATCH', { id: a.id, action: 'signout' }, 'Signed out of every device.')}>{a.id === you ? 'Sign out other devices' : 'Sign out everywhere'}</button>
                  <button className={btn} disabled={!!busy} onClick={() => setPwFor(pwFor === a.id ? null : a.id)}>Set password</button>
                  {a.totp_enabled && (
                    <button className={btn} disabled={!!busy} onClick={() => window.confirm(`Reset two-step for ${a.email}? This removes ALL of its authenticators; the next sign-in sets up a new one. To replace just one lost phone, remove that authenticator instead.`) && call(a.id + '2f', 'PATCH', { id: a.id, action: 'reset_2fa' }, 'Two-step verification reset.')}>Reset two-step</button>
                  )}
                  {a.id !== you && (
                    <>
                      <button className={btn} disabled={!!busy} onClick={() => { const r = a.role === 'owner' ? 'ops' : 'owner'; if (window.confirm(`Make ${a.email} ${r === 'owner' ? 'an Owner (master control)' : 'Operations'}?`)) call(a.id + 'r', 'PATCH', { id: a.id, action: 'role', role: r }, 'Role changed.'); }}>
                        Make {a.role === 'owner' ? 'Operations' : 'Owner'}
                      </button>
                      <button className={`${btn} ${a.is_active ? 'text-red-600' : ''}`} disabled={!!busy} onClick={() => window.confirm(`${a.is_active ? 'Deactivate' : 'Reactivate'} ${a.email}?`) && call(a.id + 'ac', 'PATCH', { id: a.id, action: a.is_active ? 'deactivate' : 'activate' }, a.is_active ? 'Account deactivated and signed out.' : 'Account reactivated.')}>
                        {a.is_active ? 'Deactivate' : 'Reactivate'}
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="rounded-lg bg-gray-50 px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-gray-700">Authenticators ({(a.authenticators || []).length}) <span className="font-normal text-gray-500">· a code from any of these signs in</span></p>
                  <button className={btn} disabled={!!busy} onClick={() => addAuthenticator(a)}>+ Add authenticator</button>
                </div>
                {(a.authenticators || []).length > 0 && (
                  <ul className="mt-1.5 space-y-1">
                    {a.authenticators.map((x: any) => (
                      <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span><b>{x.label}</b> <span className="text-gray-500">· added {when(x.created_at)} · last used {when(x.last_used_at)}</span></span>
                        <button className={`${btn} text-red-600`} disabled={!!busy} onClick={() => window.confirm(`Remove "${x.label}" from ${a.email}? Codes from that app stop working; the others keep working.`) && call(x.id + 'rm', 'PATCH', { id: a.id, action: 'remove_authenticator', authId: x.id }, 'Authenticator removed.')}>
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {invite && invite.adminId === a.id && (
                  <div className="mt-2 space-y-1.5 rounded-lg border border-retu-pink/30 bg-white p-2.5">
                    <p className="text-[11px] text-gray-700">Send this one-time link privately to the person. It works once and expires {when(invite.expiresAt)}.</p>
                    <div className="flex gap-1.5">
                      <input readOnly value={invite.link} onFocus={(e) => e.target.select()} className={`${field} font-mono text-[10px]`} aria-label="Setup link" />
                      <button className={btn} onClick={() => navigator.clipboard?.writeText(invite.link).then(() => setMsg({ ok: true, text: 'Setup link copied.' }))}>Copy</button>
                    </div>
                  </div>
                )}
              </div>
              {pwFor === a.id && (
                <div className="flex flex-wrap items-center gap-2">
                  <input type="password" autoComplete="new-password" className={`${field} max-w-[260px]`} placeholder="New password (12+ characters)" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
                  <button className={btn} disabled={!!busy || newPw.length < 12} onClick={async () => { if (await call(a.id + 'pw', 'PATCH', { id: a.id, action: 'password', password: newPw }, a.id === you ? 'Password changed; your other devices are signed out.' : 'Password changed; signed out of every device.')) { setPwFor(null); setNewPw(''); } }}>
                    Save password
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={create} className="mt-5 rounded-xl border border-retu-border bg-gray-50/60 p-4 space-y-3">
          <p className="flex items-center gap-2 text-xs font-bold text-retu-charcoal"><UserPlus className="w-4 h-4" /> Add an admin</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input className={field} type="email" required placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} aria-label="Email" />
            <input className={field} required placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Name" />
            <select className={field} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} aria-label="Role">
              <option value="ops">Operations</option>
              <option value="owner">Owner (master control)</option>
            </select>
            <span />
            <input className={field} type="password" autoComplete="new-password" required minLength={12} placeholder="Password (12+ characters)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} aria-label="Password" />
            <input className={field} type="password" autoComplete="new-password" required minLength={12} placeholder="Confirm password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} aria-label="Confirm password" />
          </div>
          <button type="submit" disabled={!!busy} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-retu-pink text-white text-xs font-semibold hover:opacity-90 active:scale-[0.98] transition disabled:opacity-60">
            {busy === 'create' && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Create account
          </button>
          <p className="text-[11px] text-gray-500">Share the password with them privately; they set up two-step verification at their first sign-in.</p>
        </form>
      </div>

      <div className="bg-white rounded-2xl border border-retu-border p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <History className="w-5 h-5 mt-0.5 text-retu-charcoal" />
          <div>
            <h3 className="text-sm font-bold text-retu-charcoal">Activity log</h3>
            <p className="mt-1 text-xs text-gray-600">Every sign-in and every change made in the admin, newest first (last 150).</p>
          </div>
        </div>
        <div className="mt-3 max-h-[360px] overflow-y-auto">
          {!log ? (
            <p className="py-3 text-xs text-gray-400 flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…</p>
          ) : log.length === 0 ? (
            <p className="py-3 text-xs text-gray-400">No activity recorded yet.</p>
          ) : (
            <table className="w-full text-[11px]">
              <thead className="text-left text-gray-500">
                <tr><th className="py-1.5 font-semibold">When</th><th className="py-1.5 font-semibold">Who</th><th className="py-1.5 font-semibold">What</th><th className="py-1.5 font-semibold">IP</th></tr>
              </thead>
              <tbody>
                {log.map((e) => (
                  <tr key={e.id} className="border-t border-retu-border">
                    <td className="py-1.5 pr-2 whitespace-nowrap">{when(e.created_at)}</td>
                    <td className="py-1.5 pr-2">{e.email} <span className="text-gray-400">({e.actor_type === 'owner' ? 'Owner' : 'Ops'})</span></td>
                    <td className="py-1.5 pr-2 font-mono">{e.action}</td>
                    <td className="py-1.5 text-gray-500">{e.ip_address || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
