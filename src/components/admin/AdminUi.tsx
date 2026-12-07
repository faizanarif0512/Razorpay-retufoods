'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

// Small visual helpers for the admin dashboard. No data or behaviour lives here.

/** Counts up to `value` once (≈600ms, ease-out). Respects reduced-motion. */
export function AnimatedNumber({ value, format = (n) => String(Math.round(n)) }: { value: number; format?: (n: number) => string }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const target = Number.isFinite(value) ? value : 0;
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(target);
      return;
    }
    const start = performance.now();
    const begin = from.current;
    const dur = 600;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(begin + (target - begin) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{format(shown)}</>;
}

/** Floating dock for the existing tab buttons, with a sliding active indicator. */
export function TabDock({ activeKey, children }: { activeKey: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ x: number; w: number } | null>(null);
  const measure = () => {
    const el = ref.current?.querySelector<HTMLElement>('.adm-tab.is-active');
    if (el) setBox({ x: el.offsetLeft, w: el.offsetWidth });
  };
  useLayoutEffect(measure, [activeKey]);
  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  return (
    <div ref={ref} className="adm-dock" role="tablist">
      <span
        className="adm-dock-indicator"
        aria-hidden
        style={{ transform: `translateX(${box?.x ?? 0}px)`, width: box?.w ?? 0, opacity: box ? 1 : 0 }}
      />
      {children}
    </div>
  );
}
