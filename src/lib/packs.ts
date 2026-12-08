// mi-biotics™ six-pack catalogue, as in the client's product-page wireframe.
// Flavour dots use the brand palette (pink, mango, purple).
// A pack is sold when it has a six-pack variant in the database that is active and in stock;
// everything else shows as "Coming soon". Prices come from the database, never from here.

export type Flavour = 'lychee' | 'mango' | 'jeera';

export const FLAVOURS: Record<Flavour, { name: string; color: string }> = {
  lychee: { name: 'Lychee', color: '#EE1745' },
  mango: { name: 'Mango', color: '#F4C52B' },
  jeera: { name: 'Spicy Jeera', color: '#B94E9F' },
};

export interface PackDef {
  key: string;
  name: string;
  group: 'mixed' | 'single';
  /** Six shots, in order, for the flavour dots */
  shots: Flavour[];
  contents: string;
  /** Six-pack variant in the database (null = not made yet) */
  variantId: string | null;
  badge?: string;
}

export const PACKS: PackDef[] = [
  { key: 'lychee-mango', name: 'Lychee & Mango', group: 'mixed', shots: ['lychee', 'lychee', 'lychee', 'mango', 'mango', 'mango'], contents: '3 × Lychee + 3 × Mango', variantId: 'var_duo_6p', badge: 'Launch pack' },
  { key: 'lychee-jeera', name: 'Lychee & Spicy Jeera', group: 'mixed', shots: ['lychee', 'lychee', 'lychee', 'jeera', 'jeera', 'jeera'], contents: '3 × Lychee + 3 × Spicy Jeera', variantId: 'var_duo_lj_6p' },
  { key: 'mango-jeera', name: 'Mango & Spicy Jeera', group: 'mixed', shots: ['mango', 'mango', 'mango', 'jeera', 'jeera', 'jeera'], contents: '3 × Mango + 3 × Spicy Jeera', variantId: 'var_duo_mj_6p' },
  { key: 'lychee', name: 'Lychee', group: 'single', shots: Array(6).fill('lychee'), contents: '6 × Lychee', variantId: 'var_lychee_6p' },
  { key: 'mango', name: 'Mango', group: 'single', shots: Array(6).fill('mango'), contents: '6 × Mango', variantId: 'var_mango_6p' },
  { key: 'jeera', name: 'Spicy Jeera', group: 'single', shots: Array(6).fill('jeera'), contents: '6 × Spicy Jeera', variantId: 'var_jeera_6p' },
];

export const packByVariant = (variantId: string | null | undefined) => PACKS.find((p) => p.variantId && p.variantId === variantId);
export const packByKey = (key: string | null | undefined) => PACKS.find((p) => p.key === key);

/** "6 Lychee + 3 Mango + 3 Spicy Jeera" for a list of packs (one per week) */
export function boxContents(variantIds: string[]): string {
  const n: Record<Flavour, number> = { lychee: 0, mango: 0, jeera: 0 };
  for (const v of variantIds) for (const f of packByVariant(v)?.shots || []) n[f]++;
  return (Object.keys(n) as Flavour[])
    .filter((f) => n[f] > 0)
    .map((f) => `${n[f]} ${FLAVOURS[f].name}`)
    .join(' + ');
}

/** Usual mix of a subscription, padded/trimmed to the plan's number of packs */
export function normaliseMix(mix: unknown, packs: number, fallbackVariant: string): string[] {
  const arr = Array.isArray(mix) ? mix.filter((x) => typeof x === 'string') : [];
  return Array.from({ length: packs }, (_, i) => (arr[i] as string) || arr[0] || fallbackVariant);
}
