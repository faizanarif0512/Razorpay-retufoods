import { unstable_cache, revalidateTag } from 'next/cache';
import { getSellablePacks, getActivePlans } from './db/subscriptions';
import { getAllProducts } from './db/service';
import { checkPincode } from './db/pincodes';

// Server-side cache for data that rarely changes. Each entry is cleared the moment an admin edits it
// (revalidateTag) and also refreshes on its own after a short time as a safety net.
// Payment-time checks (checkout, subscribe) still read fresh data; this cache is for display.
export const TAGS = { catalogue: 'catalogue', pincodes: 'pincodes' } as const;

/** Packs on sale with prices and stock (product page, subscription editor) */
export const cachedSellablePacks = unstable_cache(() => getSellablePacks(), ['sellable-packs'], { revalidate: 60, tags: [TAGS.catalogue] });

/** Active subscription plans and prices */
export const cachedActivePlans = unstable_cache(() => getActivePlans(), ['active-plans'], { revalidate: 300, tags: [TAGS.catalogue] });

/** Public product list */
export const cachedProducts = unstable_cache(() => getAllProducts(false), ['products-public'], { revalidate: 300, tags: [TAGS.catalogue] });

/** Delivery check for one PIN code (cached per PIN code) */
export const cachedPincode = unstable_cache((pin: string) => checkPincode(pin), ['pincode'], { revalidate: 3600, tags: [TAGS.pincodes] });

/** Call after any admin change to products, packs, prices, plans or stock */
export const invalidateCatalogue = () => revalidateTag(TAGS.catalogue);
/** Call after delivery areas change */
export const invalidatePincodes = () => revalidateTag(TAGS.pincodes);
