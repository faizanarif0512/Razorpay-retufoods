'use client';

// Tiny in-memory cache for admin GET endpoints (stale-while-revalidate).
// A tab shows the last data at once, then refreshes quietly in the background.
// Identical requests in flight are shared, and tabs can be preloaded at idle.

type Entry = { data: any; at: number };
const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<any>>();

export function peekAdmin<T = any>(url: string): T | undefined {
  return store.get(url)?.data;
}

/** Always hits the network (shared if already in flight); caches successful JSON. */
export function adminFetch<T = any>(url: string): Promise<T> {
  const running = inflight.get(url);
  if (running) return running;
  const p = fetch(url, { cache: 'no-store' })
    .then(async (res) => {
      const data = await res.json();
      if (res.ok && data?.success !== false) store.set(url, { data, at: Date.now() });
      return data;
    })
    .finally(() => inflight.delete(url));
  inflight.set(url, p);
  return p;
}

/** Warm the cache for tabs the admin hasn't opened yet (skips fresh entries). */
export function prefetchAdmin(urls: string[], maxAgeMs = 30_000) {
  const run = () => {
    for (const u of urls) {
      const e = store.get(u);
      if (!e || Date.now() - e.at > maxAgeMs) adminFetch(u).catch(() => {});
    }
  };
  const w = window as any;
  if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(run, { timeout: 1500 });
  else setTimeout(run, 300);
}

export function clearAdminCache() {
  store.clear();
}
