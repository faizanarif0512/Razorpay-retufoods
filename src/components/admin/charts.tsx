'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

// Hand-built SVG charts for the admin dashboard: brand-styled, light, interactive.
// They only draw the numbers they are given.

export const CHART = {
  pink: '#EE1745',
  pinkSoft: '#F7849C',
  ink: '#171717',
  mango: '#FBB6C6',
  plum: '#A3123A',
  sage: '#5E0A22',
  sky: '#F25C7C',
  grey: '#B9B3A9',
  grid: 'rgba(23,23,23,0.06)',
  muted: '#8A857D',
};

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Monotone cubic curve through points (no overshoot below zero) */
function smoothPath(pts: [number, number][]) {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : '';
  const n = pts.length;
  const dx: number[] = [], dy: number[] = [], m: number[] = [], t: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1][0] - pts[i][0];
    dy[i] = pts[i + 1][1] - pts[i][1];
    m[i] = dy[i] / (dx[i] || 1);
  }
  t[0] = m[0];
  t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${pts[i][0] + h},${pts[i][1] + h * t[i]} ${pts[i + 1][0] - h},${pts[i + 1][1] - h * t[i + 1]} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return d;
}

const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
};

export function Tooltip({ x, y, children, containerWidth }: { x: number; y: number; children: React.ReactNode; containerWidth: number }) {
  const flip = x > containerWidth - 170;
  return (
    <div
      className="adm-tip pointer-events-none absolute z-10"
      style={{ left: x, top: y, transform: `translate(${flip ? 'calc(-100% - 14px)' : '14px'}, -50%)` }}
    >
      {children}
    </div>
  );
}

export interface Series { key: string; label: string; values: number[]; color: string; dashed?: boolean }

/** Smooth area/line chart with crosshair, floating tooltip and draw-in animation */
export function AreaChart({
  labels, series, height = 220, format = (n) => String(n), animateKey,
}: { labels: string[]; series: Series[]; height?: number; format?: (n: number) => string; animateKey?: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const gid = useId().replace(/:/g, '');
  const pad = { l: 44, r: 12, t: 14, b: 26 };
  const iw = Math.max(0, w - pad.l - pad.r), ih = height - pad.t - pad.b;
  const visible = series.filter((s) => !hidden[s.key]);
  const max = niceMax(Math.max(0, ...visible.flatMap((s) => s.values)));
  const n = labels.length;
  const xAt = (i: number) => pad.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const yAt = (v: number) => pad.t + ih - (v / max) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 72))));

  const onMove = (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = e.clientX - r.left - pad.l;
    setHover(Math.max(0, Math.min(n - 1, Math.round((x / (iw || 1)) * (n - 1)))));
  };

  return (
    <div>
      <div ref={ref} className="relative" style={{ height }} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        {w > 0 && (
          <svg width={w} height={height} className="block overflow-visible">
            <defs>
              {series.map((s) => (
                <linearGradient key={s.key} id={`${gid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={s.dashed ? 0 : 0.22} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>
            {ticks.map((t, ti) => (
              <g key={t}>
                <line x1={pad.l} x2={pad.l + iw} y1={yAt(t)} y2={yAt(t)} stroke={CHART.grid} strokeDasharray={t === 0 ? '' : '3 4'} />
                {(ti === 0 || format(t) !== format(ticks[ti - 1])) && <text x={pad.l - 8} y={yAt(t)} dy="0.32em" textAnchor="end" className="adm-axis">{format(t)}</text>}
              </g>
            ))}
            {labels.map((l, i) => ((i % step === 0 && n - 1 - i >= step * 0.6) || i === n - 1) && (
              <text key={i} x={xAt(i)} y={height - 6} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} className="adm-axis">{l}</text>
            ))}
            <g key={animateKey}>
              {visible.map((s) => {
                const pts = s.values.map((v, i) => [xAt(i), yAt(v)] as [number, number]);
                const line = smoothPath(pts);
                const area = `${line} L${xAt(n - 1)},${yAt(0)} L${xAt(0)},${yAt(0)} Z`;
                return (
                  <g key={s.key}>
                    {!s.dashed && <path d={area} fill={`url(#${gid}-${s.key})`} className="adm-area-fill" />}
                    <path d={line} fill="none" stroke={s.color} strokeWidth={s.dashed ? 1.5 : 2.25} strokeDasharray={s.dashed ? '4 4' : undefined} strokeLinecap="round" pathLength={1} className={s.dashed ? 'adm-line-fade' : 'adm-line-draw'} />
                  </g>
                );
              })}
            </g>
            {hover !== null && (
              <g>
                <line x1={xAt(hover)} x2={xAt(hover)} y1={pad.t} y2={pad.t + ih} stroke={CHART.ink} strokeOpacity={0.18} />
                {visible.map((s) => (
                  <circle key={s.key} cx={xAt(hover)} cy={yAt(s.values[hover] || 0)} r={4.5} fill="#fff" stroke={s.color} strokeWidth={2} />
                ))}
              </g>
            )}
          </svg>
        )}
        {hover !== null && w > 0 && (
          <Tooltip x={xAt(hover)} y={pad.t + ih / 2} containerWidth={w}>
            <p className="adm-tip-title">{labels[hover]}</p>
            {visible.map((s) => (
              <p key={s.key} className="adm-tip-row"><i style={{ background: s.color }} />{s.label}<b>{format(s.values[hover] || 0)}</b></p>
            ))}
          </Tooltip>
        )}
      </div>
      {series.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {series.map((s) => (
            <button key={s.key} type="button" onClick={() => setHidden((h) => ({ ...h, [s.key]: !h[s.key] }))} className={`adm-legend ${hidden[s.key] ? 'is-off' : ''}`}>
              <i style={{ background: s.color, opacity: s.dashed ? 0.5 : 1 }} />{s.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Stacked bars with hover tooltip and toggleable legend */
export function StackedBars({ labels, stacks, height = 180 }: { labels: string[]; stacks: Series[]; height?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const vis = stacks.filter((s) => !hidden[s.key]);
  const totals = labels.map((_, i) => vis.reduce((a, s) => a + (s.values[i] || 0), 0));
  const max = niceMax(Math.max(1, ...totals));
  const pad = { l: 26, r: 4, t: 8, b: 22 };
  const iw = Math.max(0, w - pad.l - pad.r), ih = height - pad.t - pad.b;
  const n = labels.length;
  const slot = iw / Math.max(1, n);
  const bw = Math.max(3, Math.min(22, slot * 0.62));
  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 56))));
  return (
    <div>
      <div ref={ref} className="relative" style={{ height }} onMouseLeave={() => setHover(null)}>
        {w > 0 && (
          <svg width={w} height={height} className="block overflow-visible">
            {[0, 0.5, 1].map((f) => (
              <g key={f}>
                <line x1={pad.l} x2={pad.l + iw} y1={pad.t + ih - f * ih} y2={pad.t + ih - f * ih} stroke={CHART.grid} strokeDasharray={f ? '3 4' : ''} />
                <text x={pad.l - 6} y={pad.t + ih - f * ih} dy="0.32em" textAnchor="end" className="adm-axis">{Math.round(f * max)}</text>
              </g>
            ))}
            {labels.map((l, i) => {
              let acc = 0;
              const x = pad.l + i * slot + (slot - bw) / 2;
              return (
                <g key={i} onMouseEnter={() => setHover(i)} opacity={hover === null || hover === i ? 1 : 0.45} style={{ transition: 'opacity 160ms ease' }}>
                  <rect x={pad.l + i * slot} y={pad.t} width={slot} height={ih} fill="transparent" />
                  {vis.map((s, si) => {
                    const v = s.values[i] || 0;
                    const h = (v / max) * ih;
                    const y = pad.t + ih - acc - h;
                    acc += h;
                    if (!v) return null;
                    const top = si === vis.length - 1 || vis.slice(si + 1).every((t) => !(t.values[i] || 0));
                    return <rect key={s.key} x={x} y={y} width={bw} height={Math.max(0, h - (top ? 0 : 1))} rx={top ? Math.min(5, bw / 2) : 1.5} fill={s.color} className="adm-bar-grow" style={{ animationDelay: `${Math.min(i * 12, 240)}ms` }} />;
                  })}
                  {((i % step === 0 && n - 1 - i >= step * 0.6) || i === n - 1) && <text x={pad.l + i * slot + slot / 2} y={height - 5} textAnchor="middle" className="adm-axis">{l}</text>}
                </g>
              );
            })}
          </svg>
        )}
        {hover !== null && w > 0 && (
          <Tooltip x={pad.l + hover * slot + slot / 2} y={pad.t + ih / 2} containerWidth={w}>
            <p className="adm-tip-title">{labels[hover]} · {totals[hover]} orders</p>
            {vis.filter((s) => s.values[hover]).map((s) => (
              <p key={s.key} className="adm-tip-row"><i style={{ background: s.color }} />{s.label}<b>{s.values[hover]}</b></p>
            ))}
          </Tooltip>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {stacks.map((s) => (
          <button key={s.key} type="button" onClick={() => setHidden((h) => ({ ...h, [s.key]: !h[s.key] }))} className={`adm-legend ${hidden[s.key] ? 'is-off' : ''}`}>
            <i style={{ background: s.color }} />{s.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Interactive donut: hover a segment or legend row to highlight it */
export function Donut({ segments, size = 150, centerLabel, format = (n) => String(n) }: {
  segments: { label: string; value: number; color: string }[]; size?: number; centerLabel: string; format?: (n: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const total = segments.reduce((a, s) => a + s.value, 0);
  const r = size / 2 - 10, c = 2 * Math.PI * r;
  let offset = 0;
  const active = hover !== null ? segments[hover] : null;
  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(23,23,23,0.06)" strokeWidth={14} />
          {total > 0 && segments.map((s, i) => {
            const len = (s.value / total) * c;
            const el = (
              <circle key={s.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color}
                strokeWidth={hover === i ? 18 : 14} strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={-offset}
                className="adm-donut-seg" style={{ opacity: hover === null || hover === i ? 1 : 0.35 }}
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
            );
            offset += len;
            return el;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="adm-donut-value">{format(active ? active.value : total)}</span>
          <span className="adm-donut-label">{active ? active.label : centerLabel}</span>
        </div>
      </div>
      <ul className="min-w-[140px] flex-1 space-y-1.5">
        {segments.map((s, i) => (
          <li key={s.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className={`adm-donut-row ${hover === i ? 'is-hover' : ''}`}>
            <i style={{ background: s.color }} />
            <span className="flex-1">{s.label}</span>
            <b>{format(s.value)}</b>
            <span className="adm-pct">{total ? Math.round((s.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Compact sparkline with hover readout */
export function Sparkline({ values, color = CHART.pink, height = 34, labels, format = (n) => String(n) }: {
  values: number[]; color?: string; height?: number; labels?: string[]; format?: (n: number) => string;
}) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const gid = useId().replace(/:/g, '');
  const max = Math.max(1, ...values);
  const n = values.length;
  const xAt = (i: number) => (n <= 1 ? w / 2 : (i / (n - 1)) * (w - 4) + 2);
  const yAt = (v: number) => height - 3 - (v / max) * (height - 8);
  const pts = values.map((v, i) => [xAt(i), yAt(v)] as [number, number]);
  const line = smoothPath(pts);
  return (
    <div ref={ref} className="relative" style={{ height }}
      onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / (r.width || 1)) * (n - 1))))); }}
      onMouseLeave={() => setHover(null)}>
      {w > 0 && n > 0 && (
        <svg width={w} height={height} className="block overflow-visible">
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.25} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={`${line} L${xAt(n - 1)},${height} L${xAt(0)},${height} Z`} fill={`url(#${gid})`} className="adm-area-fill" />
          <path d={line} fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" pathLength={1} className="adm-line-draw" />
          {hover !== null && <circle cx={xAt(hover)} cy={yAt(values[hover])} r={3.5} fill="#fff" stroke={color} strokeWidth={2} />}
        </svg>
      )}
      {hover !== null && (
        <div className="adm-spark-tip">{labels ? `${labels[hover]} · ` : ''}{format(values[hover])}</div>
      )}
    </div>
  );
}

/** Progress ring (0..1) with animated sweep */
export function ProgressRing({ value, size = 64, stroke = 7, color = CHART.pink, label }: { value: number; size?: number; stroke?: number; color?: string; label?: string }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(23,23,23,0.07)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v)} className="adm-ring" />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[12px] font-semibold tabular-nums">{label ?? `${Math.round(v * 100)}%`}</span>
    </div>
  );
}

/** Weekday × hour heatmap of order counts */
export function Heatmap({ grid }: { grid: number[][] }) {
  const [hover, setHover] = useState<{ d: number; h: number } | null>(null);
  const max = Math.max(1, ...grid.flat());
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const fmtH = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? 'am' : 'pm'}`;
  return (
    <div className="relative">
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: '28px repeat(24, minmax(0, 1fr))' }}>
        {grid.map((row, d) => (
          <React.Fragment key={d}>
            <span className="adm-axis self-center">{days[d]}</span>
            {row.map((v, h) => (
              <span key={h} onMouseEnter={() => setHover({ d, h })} onMouseLeave={() => setHover(null)}
                className="adm-heat-cell"
                style={{ background: v ? `rgba(238,23,69,${0.12 + (v / max) * 0.78})` : 'rgba(23,23,23,0.045)', outline: hover?.d === d && hover?.h === h ? '1.5px solid #171717' : 'none' }} />
            ))}
          </React.Fragment>
        ))}
        <span />
        {Array.from({ length: 24 }, (_, h) => (
          <span key={h} className="adm-axis text-center">{h % 6 === 0 ? fmtH(h) : ''}</span>
        ))}
      </div>
      <p className="mt-2 h-4 text-[11px] text-[color:var(--adm-muted)]">
        {hover ? `${days[hover.d]} ${fmtH(hover.h)}–${fmtH((hover.h + 1) % 24)}: ${grid[hover.d][hover.h]} paid order${grid[hover.d][hover.h] === 1 ? '' : 's'}` : 'Hover a cell to see paid orders by day and hour (India time)'}
      </p>
    </div>
  );
}

export const useChartLabels = (dates: string[]) =>
  useMemo(() => dates.map((d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })), [dates]);
