'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { adminFetch, peekAdmin } from '@/lib/adminCache';
import {
  IndianRupee, ShoppingBag, Truck, Users, Repeat, Package, AlertTriangle, MapPin, Clock, ArrowUpRight, ArrowDownRight,
  CalendarClock, Sparkles, ChevronRight, RefreshCw,
} from 'lucide-react';
import { AnimatedNumber, Odometer } from './AdminUi';
import { FLAVOURS } from '@/lib/packs';
import { AreaChart, StackedBars, Donut, Sparkline, ProgressRing, Heatmap, CHART, useChartLabels } from './charts';

// Overview "command centre": every figure comes from /api/admin/analytics (real data only).

type A = any;
const rupees = (paise: number) => `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;
const compactRupees = (paise: number) => {
  const r = paise / 100;
  if (r >= 100000) return `₹${(r / 100000).toFixed(r >= 1000000 ? 0 : 1)}L`;
  if (r >= 1000) return `₹${(r / 1000).toFixed(r >= 10000 ? 0 : 1)}K`;
  return `₹${Math.round(r)}`;
};
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const pctChange = (now: number, before: number) => (before > 0 ? ((now - before) / before) * 100 : null);

const FULFIL: Record<string, { label: string; color: string }> = {
  confirmed: { label: 'Confirmed', color: CHART.mango },
  processing: { label: 'Processing', color: CHART.plum },
  shipped: { label: 'Shipped', color: CHART.sky },
  delivered: { label: 'Delivered', color: CHART.sage },
  cancelled: { label: 'Cancelled', color: CHART.grey },
};
const SUB_STATUS: Record<string, { label: string; color: string }> = {
  active: { label: 'Active', color: CHART.pink },
  authenticated: { label: 'Starting', color: CHART.pinkSoft },
  paused: { label: 'Paused', color: CHART.mango },
  pending: { label: 'Payment retrying', color: CHART.plum },
  halted: { label: 'Halted', color: '#7A1030' },
  cancelled: { label: 'Cancelled', color: CHART.grey },
  completed: { label: 'Completed', color: CHART.sage },
  expired: { label: 'Expired', color: '#F3DCE2' },
};

function Delta({ value, suffix = 'vs previous period' }: { value: number | null; suffix?: string }) {
  if (value === null) return <span className="adm-delta is-flat">No earlier data to compare</span>;
  const up = value >= 0;
  return (
    <span className={`adm-delta ${up ? 'is-up' : 'is-down'}`}>
      {up ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
      {Math.abs(value).toFixed(Math.abs(value) < 10 ? 1 : 0)}% <em>{suffix}</em>
    </span>
  );
}

function Card({ className = '', children, tone = 'glass' }: { className?: string; children: React.ReactNode; tone?: 'glass' | 'feature' | 'ink' | 'quiet' }) {
  return <section className={`adm-card adm-card--${tone} ${className}`}>{children}</section>;
}

function CardHead({ icon: Icon, title, hint, right }: { icon: any; title: string; hint?: string; right?: React.ReactNode }) {
  return (
    <header className="adm-card-head">
      <div className="flex items-center gap-2.5">
        <span className="adm-icon"><Icon className="h-4 w-4" /></span>
        <div>
          <h3 className="adm-card-title">{title}</h3>
          {hint && <p className="adm-card-hint">{hint}</p>}
        </div>
      </div>
      {right}
    </header>
  );
}

const PERIODS = [7, 30, 90, 180] as const;

export default function AdminOverview({
  initialStats, adminName, onReviewCancellations, onViewOrders,
}: { initialStats: A; adminName: string; onReviewCancellations: () => void; onViewOrders: () => void }) {
  const [data, setData] = useState<A | null>(() => peekAdmin('/api/admin/analytics')?.analytics || null);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(30);
  const [loadingAgain, setLoadingAgain] = useState(false);

  const load = () => {
    setLoadingAgain(true);
    adminFetch('/api/admin/analytics')
      .then((d) => (d.success ? setData(d.analytics) : setError(d.error || 'Could not load analytics')))
      .catch(() => setError('Could not load analytics'))
      .finally(() => setLoadingAgain(false));
  };
  useEffect(load, []);

  const days: A[] = data?.days || [];
  const win = days.slice(-period);
  const prev = days.slice(-period * 2, -period);
  const dates = useMemo(() => win.map((d) => d.date), [data, period]); // eslint-disable-line react-hooks/exhaustive-deps
  const labels = useChartLabels(dates);

  const revenue = win.map((d) => d.revenue);
  const prevRevenue = prev.length === win.length ? prev.map((d) => d.revenue) : [];
  const revNow = sum(revenue);
  const revBefore = prev.length === win.length ? sum(prevRevenue) : 0;
  const ordersNow = sum(win.map((d) => d.orders));
  const ordersBefore = prev.length === win.length ? sum(prev.map((d) => d.orders)) : 0;
  const aovNow = ordersNow ? revNow / ordersNow : 0;
  const aovBefore = ordersBefore ? revBefore / ordersBefore : 0;
  const newCust = sum(win.map((d) => d.newCustomers));
  const returning = sum(win.map((d) => d.returningOrders));

  // Weekly buckets for compact trends
  const weekly = (key: string) => {
    const out: number[] = [];
    for (let i = Math.max(0, days.length - 12 * 7); i < days.length; i += 7) out.push(sum(days.slice(i, i + 7).map((d) => d[key] || 0)));
    return out;
  };
  const weeklyAov = (() => {
    const out: number[] = [];
    for (let i = Math.max(0, days.length - 12 * 7); i < days.length; i += 7) {
      const s = days.slice(i, i + 7);
      const o = sum(s.map((d) => d.orders));
      out.push(o ? sum(s.map((d) => d.revenue)) / o : 0);
    }
    return out;
  })();

  const fulfilTotal = data ? (Object.values(data.fulfilment) as number[]).reduce((a, b) => a + b, 0) : 0;
  const delivered = data?.fulfilment?.delivered || 0;
  const hour = Number(new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }));
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  // Generic admin accounts ("… Administrator", "admin@…") get a team greeting instead of a fake first name
  const firstName = !adminName || /admin/i.test(adminName) ? 'Team Retü' : adminName.split(/[\s@]/)[0];
  const todayLabel = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });

  const lowStock = initialStats.lowStockVariants || [];
  const expiring = (data?.inventory || []).filter((v: A) => v.expiringSoon > 0);

  return (
    <div className="adm-overview space-y-5">
      {/* Greeting */}
      <div className="adm-greeting">
        <div>
          <p className="adm-eyebrow"><Sparkles className="h-3.5 w-3.5" />{todayLabel}</p>
          <h1 className="adm-hello">{greeting}, <span>{firstName.charAt(0).toUpperCase() + firstName.slice(1)}</span></h1>
          <p className="adm-sub">
            {initialStats.awaitingFulfilment
              ? <>You have <b>{initialStats.awaitingFulfilment}</b> paid {initialStats.awaitingFulfilment === 1 ? 'order' : 'orders'} waiting to be packed{initialStats.cancellationRequestsCount ? <> and <b>{initialStats.cancellationRequestsCount}</b> cancellation {initialStats.cancellationRequestsCount === 1 ? 'request' : 'requests'} to review</> : null}.</>
              : 'Everything paid has been dispatched. Nice work.'}
          </p>
        </div>
        <div className="adm-period" role="tablist" aria-label="Period">
          {PERIODS.map((p) => (
            <button key={p} type="button" role="tab" aria-selected={period === p} onClick={() => setPeriod(p)} className={period === p ? 'is-active' : ''}>
              {p === 180 ? '6M' : `${p}D`}
            </button>
          ))}
          <button type="button" onClick={load} aria-label="Refresh analytics" className="adm-period-refresh" disabled={loadingAgain}>
            <RefreshCw className={`h-3.5 w-3.5 ${loadingAgain ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Operational alerts (existing controls preserved) */}
      {(initialStats.cancellationRequestsCount > 0 || lowStock.length > 0 || expiring.length > 0 || initialStats.failedOrders > 0) && (
        <div className="adm-alerts">
          {initialStats.cancellationRequestsCount > 0 && (
            <div className="adm-alert is-amber">
              <span className="adm-alert-num">{initialStats.cancellationRequestsCount}</span>
              <div className="min-w-0 flex-1">
                <p className="adm-alert-title">Cancellation &amp; refund {initialStats.cancellationRequestsCount === 1 ? 'request' : 'requests'} awaiting review</p>
                <p className="adm-alert-text">Check cold-chain dispatch status before approving a Razorpay refund or declining.</p>
              </div>
              <button type="button" onClick={onReviewCancellations} className="adm-alert-btn">Review Requests</button>
            </div>
          )}
          {lowStock.length > 0 && (
            <div className="adm-alert is-red">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="adm-alert-title">Inventory threshold warning: these items need restock</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {lowStock.map((v: A) => (
                    <span key={v.id} className="adm-stock-chip">{v.product_name} ({v.variant_name}) <b>{v.stock_quantity} left</b></span>
                  ))}
                </div>
              </div>
            </div>
          )}
          {expiring.length > 0 && (
            <div className="adm-alert is-amber">
              <CalendarClock className="h-4 w-4 shrink-0" />
              <p className="adm-alert-title flex-1">{sum(expiring.map((v: A) => v.expiringSoon))} units across {expiring.length} {expiring.length === 1 ? 'pack' : 'packs'} reach their best-before date within 14 days</p>
            </div>
          )}
          {initialStats.failedOrders > 0 && (
            <div className="adm-alert is-quiet">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <p className="adm-alert-title flex-1">{initialStats.failedOrders} {initialStats.failedOrders === 1 ? 'payment' : 'payments'} failed in total</p>
            </div>
          )}
        </div>
      )}

      {error && <div className="adm-alert is-red"><AlertTriangle className="h-4 w-4" /><p className="adm-alert-title">{error}</p></div>}

      {/* Bento grid */}
      <div className="adm-bento-grid">
        {/* Revenue centrepiece */}
        <Card tone="feature" className="adm-span-rev">
          <CardHead icon={IndianRupee} title="Revenue" hint={`Paid orders · last ${period === 180 ? '6 months' : `${period} days`}`} />
          <div className="mt-1 flex flex-wrap items-end gap-x-5 gap-y-2">
            {data ? <p className="adm-hero-value">₹<Odometer value={Math.round(revNow / 100)} /></p> : <span className="adm-skeleton h-12 w-48" />}
            {data && <Delta value={pctChange(revNow, revBefore)} />}
          </div>
          <p className="adm-card-hint mt-1">All-time reconciled sales <b className="text-[color:var(--adm-ink)]">{rupees(initialStats.grossSalesPaise || 0)}</b></p>
          <div className="mt-4">
            {data ? (
              <AreaChart
                animateKey={String(period)}
                labels={labels}
                height={240}
                format={compactRupees}
                series={[
                  { key: 'rev', label: 'This period', values: revenue, color: CHART.pink },
                  ...(prevRevenue.length ? [{ key: 'prev', label: 'Previous period', values: prevRevenue, color: '#A8A39B', dashed: true }] : []),
                ]}
              />
            ) : <div className="adm-skeleton h-[240px] w-full" />}
          </div>
        </Card>

        {/* KPI stack */}
        <div className="adm-span-kpis adm-kpi-stack">
          <Card className="adm-kpi">
            <div className="adm-kpi-top"><span className="adm-icon"><ShoppingBag className="h-4 w-4" /></span><span className="adm-kpi-title">Paid orders</span></div>
            <p className="adm-kpi-value"><AnimatedNumber value={ordersNow} /></p>
            <Delta value={pctChange(ordersNow, ordersBefore)} />
            <Sparkline values={win.map((d) => d.orders)} labels={labels} format={(n) => `${n} orders`} color={CHART.ink} />
            <p className="adm-kpi-foot">{initialStats.totalOrders || 0} orders all-time · {initialStats.pendingOrders || 0} pending payment</p>
          </Card>
          <Card className="adm-kpi">
            <div className="adm-kpi-top"><span className="adm-icon"><IndianRupee className="h-4 w-4" /></span><span className="adm-kpi-title">Average order value</span></div>
            <p className="adm-kpi-value">₹<AnimatedNumber value={Math.round(aovNow / 100)} format={(n) => Math.round(n).toLocaleString('en-IN')} /></p>
            <Delta value={pctChange(aovNow, aovBefore)} />
            <Sparkline values={weeklyAov} format={(n) => `${rupees(n)} AOV`} color={CHART.plum} />
            <p className="adm-kpi-foot">Weekly trend, last 12 weeks</p>
          </Card>
          <Card tone="ink" className="adm-kpi">
            <div className="adm-kpi-top"><span className="adm-icon is-light"><Truck className="h-4 w-4" /></span><span className="adm-kpi-title">Awaiting dispatch</span></div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="adm-kpi-value"><AnimatedNumber value={initialStats.awaitingFulfilment || 0} /></p>
                <p className="adm-kpi-foot">Paid orders to pack</p>
              </div>
              <ProgressRing value={fulfilTotal ? delivered / fulfilTotal : 0} color={CHART.pinkSoft} label={fulfilTotal ? `${Math.round((delivered / fulfilTotal) * 100)}%` : '—'} />
            </div>
            <p className="adm-kpi-foot">Ring: share of paid orders delivered</p>
          </Card>
        </div>

        {/* Order volume */}
        <Card className="adm-span-8">
          <CardHead icon={ShoppingBag} title="Order volume by status" hint="Paid orders per day, coloured by fulfilment stage" />
          {data ? (
            <StackedBars
              labels={labels}
              height={190}
              stacks={Object.entries(FULFIL).map(([k, v]) => ({ key: k, label: v.label, color: v.color, values: win.map((d) => d.byFulfilment[k] || 0) }))}
            />
          ) : <div className="adm-skeleton h-[190px] w-full" />}
        </Card>

        {/* Fulfilment donut */}
        <Card className="adm-span-4">
          <CardHead icon={Truck} title="Fulfilment mix" hint="All paid orders" />
          {data ? (
            <Donut
              centerLabel="paid orders"
              segments={Object.entries(FULFIL).map(([k, v]) => ({ label: v.label, value: data.fulfilment[k] || 0, color: v.color })).filter((s) => s.value > 0)}
            />
          ) : <div className="adm-skeleton h-[150px] w-full" />}
          {data && (
            <div className="adm-mini-row mt-4">
              {['paid', 'pending', 'failed', 'refunded'].map((k) => (
                <div key={k}><span>{k}</span><b>{data.payment[k] || 0}</b></div>
              ))}
            </div>
          )}
        </Card>

        {/* Products */}
        <Card className="adm-span-7">
          <CardHead icon={Package} title="Best-selling products" hint="Ranked by paid revenue · sparkline shows units, last 30 days" />
          {data ? (
            data.products.length ? (
              <ul className="space-y-3.5">
                {(() => {
                  const top = data.products[0]?.revenue || 1;
                  const all = sum(data.products.map((p: A) => p.revenue)) || 1;
                  return data.products.map((p: A, i: number) => (
                    <li key={p.id} className="adm-rank">
                      <span className="adm-rank-n">{i + 1}</span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.image_url ? <img src={p.image_url} width={40} height={40} loading="lazy" decoding="async" alt="" className="adm-rank-img" /> : <span className="adm-rank-img" />}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="truncate text-[13px] font-semibold">{p.name}</p>
                          <p className="shrink-0 text-[13px] font-semibold tabular-nums">{rupees(p.revenue)}</p>
                        </div>
                        <div className="adm-bar-track mt-1.5"><span className="adm-bar-fill" style={{ width: `${(p.revenue / top) * 100}%` }} /></div>
                        <p className="mt-1 text-[11px] text-[color:var(--adm-muted)]">
                          {p.units} units · {Math.round((p.revenue / all) * 100)}% of product sales
                          {p.variants[0] ? ` · top pack: ${p.variants[0].name}` : ''}
                        </p>
                      </div>
                      <div className="hidden w-24 shrink-0 sm:block"><Sparkline values={p.spark} format={(n) => `${n} units`} color={CHART.pink} height={30} /></div>
                    </li>
                  ));
                })()}
              </ul>
            ) : <p className="adm-empty">No paid product sales yet.</p>
          ) : <div className="adm-skeleton h-[220px] w-full" />}
        </Card>

        {/* Inventory */}
        <Card className="adm-span-5">
          <CardHead icon={Package} title="Inventory" hint="Units on hand per active pack" />
          {data ? (
            <ul className="space-y-2.5">
              {(() => {
                const max = Math.max(1, ...data.inventory.map((v: A) => v.stock));
                return data.inventory.slice(0, 8).map((v: A) => (
                  <li key={v.id}>
                    <div className="flex items-baseline justify-between gap-3 text-[12px]">
                      <span className="truncate"><b className="font-semibold">{v.product.replace(/^mi-biotics™\s*/i, '').replace(/^Fermented Millet Gut Shot\s*-\s*/i, '')}</b> <span className="text-[color:var(--adm-muted)]">{v.variant}</span></span>
                      <span className={`shrink-0 tabular-nums font-semibold ${v.stock <= 15 ? 'text-red-600' : ''}`}>{v.stock}</span>
                    </div>
                    <div className="adm-bar-track mt-1"><span className={`adm-bar-fill ${v.stock <= 15 ? 'is-low' : 'is-ok'}`} style={{ width: `${(v.stock / max) * 100}%` }} /></div>
                  </li>
                ));
              })()}
            </ul>
          ) : <div className="adm-skeleton h-[220px] w-full" />}
        </Card>

        {/* Box mixes: every variation of box that has been packed */}
        <Card className="adm-span-7">
          <CardHead icon={Package} title="Box mixes" hint="Every paid box by its exact mix of six-packs" />
          {data?.boxes ? (
            <>
              <div className="mb-3 flex flex-wrap gap-2">
                {data.boxes.possible.map((x: A) => (
                  <span key={x.size} className="rounded-full bg-[color:var(--adm-pink-50)] px-2.5 py-1 text-[11px]">
                    <b>{x.size === 1 ? 'Single six-pack' : `${x.size}-pack box`}</b>: {x.seen} of {x.all} possible mixes seen
                    {x.withPacksOnSale ? ` · ${x.withPacksOnSale} possible with packs on sale` : ''}
                  </span>
                ))}
              </div>
              {data.boxes.mixes.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-[12px]">
                    <thead>
                      <tr className="text-left text-[color:var(--adm-muted)]">
                        <th className="py-1.5 font-semibold">Mix</th>
                        <th className="py-1.5 font-semibold">Box</th>
                        <th className="py-1.5 font-semibold text-right">Boxes</th>
                        <th className="py-1.5 font-semibold text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.boxes.mixes.slice(0, 12).map((m: A) => (
                        <tr key={m.key} className="border-t border-[color:var(--adm-line)]">
                          <td className="py-2 pr-2 font-semibold">{m.label}</td>
                          <td className="py-2 pr-2 text-[color:var(--adm-muted)]">{Object.entries(m.byType).map(([t, n]) => `${t} ×${n}`).join(' · ')}</td>
                          <td className="py-2 text-right tabular-nums font-semibold">{m.boxes}</td>
                          <td className="py-2 text-right tabular-nums">{rupees(m.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {data.boxes.mixes.length > 12 && <p className="mt-2 text-[11px] text-[color:var(--adm-muted)]">+ {data.boxes.mixes.length - 12} more mixes</p>}
                </div>
              ) : <p className="adm-empty">No paid boxes yet.</p>}
            </>
          ) : <div className="adm-skeleton h-[220px] w-full" />}
        </Card>

        {/* Pack demand */}
        <Card className="adm-span-5">
          <CardHead icon={ShoppingBag} title="Pack demand" hint="Six-packs sold, all packs including coming soon" />
          {data?.boxes ? (
            <>
              <ul className="space-y-2.5">
                {(() => {
                  const max = Math.max(1, ...data.boxes.packs.map((x: A) => x.packs));
                  return data.boxes.packs.map((x: A) => (
                    <li key={x.key}>
                      <div className="flex items-center justify-between gap-3 text-[12px]">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="flex shrink-0 gap-0.5">{x.shots.map((f: string, i: number) => <span key={i} className="h-2 w-2 rounded-full" style={{ background: FLAVOURS[f as keyof typeof FLAVOURS].color }} />)}</span>
                          <b className="truncate font-semibold">{x.name}</b>
                          {!x.onSale && <span className="shrink-0 text-[10px] text-[color:var(--adm-muted)]">coming soon</span>}
                        </span>
                        <span className="shrink-0 tabular-nums"><b>{x.packs}</b> <span className="text-[color:var(--adm-muted)]">· {x.last30} in 30d</span></span>
                      </div>
                      <div className="adm-bar-track mt-1"><span className="adm-bar-fill" style={{ width: `${(x.packs / max) * 100}%` }} /></div>
                    </li>
                  ));
                })()}
              </ul>
              <p className="adm-label mt-4">Shots by flavour</p>
              <div className="mt-1.5 flex flex-wrap gap-3 text-[12px]">
                {data.boxes.shots.map((f: A) => (
                  <span key={f.flavour} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: f.color }} />{f.name} <b className="tabular-nums">{f.shots.toLocaleString('en-IN')}</b></span>
                ))}
              </div>
            </>
          ) : <div className="adm-skeleton h-[220px] w-full" />}
        </Card>

        {/* Next boxes to prepare */}
        <Card tone="quiet" className="adm-span-12">
          <CardHead icon={Truck} title="Next boxes to prepare" hint="The next box of every live subscription, from each customer's chosen mix" />
          {data?.boxes ? (
            data.boxes.upcoming.boxes ? (
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="adm-label">Six-packs needed ({data.boxes.upcoming.boxes} box{data.boxes.upcoming.boxes === 1 ? '' : 'es'})</p>
                  <ul className="mt-1.5 space-y-1 text-[12px]">
                    {data.boxes.upcoming.packs.filter((x: A) => x.packs > 0).map((x: A) => (
                      <li key={x.key} className="flex justify-between"><span>{x.name}</span><b className="tabular-nums">{x.packs}</b></li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="adm-label">Mixes</p>
                  <ul className="mt-1.5 space-y-1 text-[12px]">
                    {data.boxes.upcoming.mixes.map((m: A) => (
                      <li key={m.label} className="flex justify-between gap-3"><span>{m.label}</span><b className="tabular-nums">{m.boxes}</b></li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : <p className="adm-empty">No live subscriptions right now.</p>
          ) : <div className="adm-skeleton h-[120px] w-full" />}
        </Card>

        {/* Subscriptions */}
        <Card tone="quiet" className="adm-span-6">
          <CardHead icon={Repeat} title="Subscriptions" hint="Recurring customers and revenue" />
          {data ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="adm-stat">
                  <span>Active now</span>
                  <b><AnimatedNumber value={(data.subscriptions.status.active || 0) + (data.subscriptions.status.authenticated || 0)} /></b>
                </div>
                <div className="adm-stat">
                  <span>Recurring revenue / 4 weeks</span>
                  <b>{data.subscriptions.recurring4wPaise ? rupees(data.subscriptions.recurring4wPaise) : '—'}</b>
                </div>
              </div>
              <div className="mt-4">
                <p className="adm-label">Active subscriptions over time</p>
                <AreaChart labels={labels} height={120} animateKey={`s${period}`} format={(n) => String(Math.round(n))}
                  series={[{ key: 'act', label: 'Active', values: win.map((d) => d.activeSubscriptions), color: CHART.plum }]} />
              </div>
              <div className="mt-4">
                <p className="adm-label">Revenue mix this period</p>
                {(() => {
                  const sub = sum(win.map((d) => d.subscriptionRevenue));
                  const one = sum(win.map((d) => d.oneTimeRevenue));
                  const t = sub + one || 1;
                  return (
                    <>
                      <div className="adm-split">
                        <span style={{ width: `${(sub / t) * 100}%`, background: CHART.plum }} title={`Subscriptions ${rupees(sub)}`} />
                        <span style={{ width: `${(one / t) * 100}%`, background: CHART.pink }} title={`One-time ${rupees(one)}`} />
                      </div>
                      <div className="mt-2 flex justify-between text-[11px]">
                        <span><i className="adm-dot" style={{ background: CHART.plum }} />Subscriptions <b>{rupees(sub)}</b></span>
                        <span><i className="adm-dot" style={{ background: CHART.pink }} />One-time <b>{rupees(one)}</b></span>
                      </div>
                    </>
                  );
                })()}
              </div>
              {data.subscriptions.total > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {Object.entries(data.subscriptions.status).map(([k, v]) => (
                    <span key={k} className="adm-status-chip"><i style={{ background: SUB_STATUS[k]?.color || CHART.grey }} />{SUB_STATUS[k]?.label || k} <b>{v as number}</b></span>
                  ))}
                </div>
              )}
            </>
          ) : <div className="adm-skeleton h-[300px] w-full" />}
        </Card>

        {/* Customers */}
        <Card className="adm-span-6">
          <CardHead icon={Users} title="Customers" hint={`${data?.totals.customers ?? '…'} accounts · ${data?.totals.buyers ?? '…'} have bought`} />
          {data ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="adm-stat"><span>New buyers this period</span><b><AnimatedNumber value={newCust} /></b></div>
                <div className="adm-stat"><span>Orders from returning buyers</span><b><AnimatedNumber value={returning} /></b></div>
              </div>
              <div className="mt-4">
                <p className="adm-label">New buyers vs returning orders</p>
                <StackedBars labels={labels} height={130} stacks={[
                  { key: 'new', label: 'New buyers', color: CHART.pink, values: win.map((d) => d.newCustomers) },
                  { key: 'ret', label: 'Returning orders', color: CHART.ink, values: win.map((d) => d.returningOrders) },
                ]} />
              </div>
              <div className="mt-4">
                <p className="adm-label">Orders per buyer</p>
                {(() => {
                  const r = data.repeat as Record<string, number>;
                  const max = Math.max(1, ...Object.values(r));
                  return (
                    <div className="adm-hist">
                      {Object.entries(r).map(([k, v]) => (
                        <div key={k} title={`${v} buyers with ${k} order${k === '1' ? '' : 's'}`}>
                          <span className="adm-hist-bar" style={{ height: `${Math.max(4, (v / max) * 100)}%` }}><em>{v}</em></span>
                          <small>{k} {k === '1' ? 'order' : 'orders'}</small>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
              <div className="mt-4">
                <p className="adm-label">New accounts per week</p>
                <Sparkline values={(() => { const s = data.signupsByDay as number[]; const o: number[] = []; for (let i = Math.max(0, s.length - 84); i < s.length; i += 7) o.push(sum(s.slice(i, i + 7))); return o; })()} format={(n) => `${n} sign-ups`} color={CHART.ink} height={40} />
              </div>
            </>
          ) : <div className="adm-skeleton h-[300px] w-full" />}
        </Card>

        {/* Heatmap */}
        <Card className="adm-span-7">
          <CardHead icon={Clock} title="When customers order" hint="All paid orders by weekday and hour" />
          {data ? <Heatmap grid={data.heatmap} /> : <div className="adm-skeleton h-[180px] w-full" />}
        </Card>

        {/* Geography */}
        <Card className="adm-span-5">
          <CardHead icon={MapPin} title="Where orders go" hint="Paid orders by city" />
          {data ? (
            data.cities.length ? (
              <>
                <ul className="space-y-2.5">
                  {data.cities.slice(0, 5).map((c: A) => (
                    <li key={c.label}>
                      <div className="flex justify-between gap-3 text-[12px]"><span className="truncate font-medium">{c.label}</span><span className="tabular-nums text-[color:var(--adm-muted)]">{c.orders} · {compactRupees(c.revenue)}</span></div>
                      <div className="adm-bar-track mt-1"><span className="adm-bar-fill is-ink" style={{ width: `${(c.orders / data.cities[0].orders) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
                {data.pincodes.length > 0 && (
                  <>
                    <p className="adm-label mt-4">Top PIN codes</p>
                    <div className="flex flex-wrap gap-1.5">
                      {data.pincodes.map((p: A) => <span key={p.label} className="adm-status-chip tabular-nums">{p.label} <b>{p.orders}</b></span>)}
                    </div>
                  </>
                )}
              </>
            ) : <p className="adm-empty">No paid orders yet.</p>
          ) : <div className="adm-skeleton h-[180px] w-full" />}
        </Card>

        {/* Recent activity (existing list + View All Orders preserved) */}
        <Card className="adm-span-12">
          <CardHead
            icon={ShoppingBag}
            title="Recent Customer Orders"
            hint="Latest 10 orders"
            right={<button type="button" onClick={onViewOrders} className="adm-link">View All Orders <ChevronRight className="h-3.5 w-3.5" /></button>}
          />
          <ul className="adm-activity">
            {(initialStats.recentOrders || []).map((o: A) => (
              <li key={o.id}>
                <span className={`adm-activity-dot ${o.payment_status === 'paid' ? 'is-paid' : ''}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-[13px]">{o.order_reference}</strong>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${o.payment_status === 'paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>{o.payment_status}</span>
                    {o.order_type === 'subscription' && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700">subscription</span>}
                  </div>
                  <p className="mt-0.5 truncate text-[12px] text-[color:var(--adm-muted)]">{o.customer_name} ({o.customer_email})</p>
                </div>
                <div className="text-right">
                  <p className="text-[13px] font-semibold tabular-nums">₹{(o.total_paise / 100).toFixed(0)}</p>
                  <p className="text-[11px] capitalize text-[color:var(--adm-muted)]">{o.fulfilment_status} · {new Date(o.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata',  day: 'numeric', month: 'short' })}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
