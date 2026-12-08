import { cachedSellablePacks, cachedActivePlans } from '@/lib/cache';
import React from 'react';
import { getSellablePacks, getActivePlans } from '@/lib/db/subscriptions';
import { getSupabase } from '@/lib/db/supabase';
import GutShotClient from './GutShotClient';

// Server loader for the mi-biotics™ Gut Shot page: sellable packs, plans and label details
export default async function GutShotPage({ initialPackKey }: { initialPackKey?: string }) {
  const [sellable, plans, productRes] = await Promise.all([
    cachedSellablePacks(),
    cachedActivePlans(),
    getSupabase().from('products').select('ingredients, nutrition_json, usage_instructions').eq('id', 'prod_duo_03').maybeSingle(),
  ]);
  const p: any = productRes.data;
  return (
    <GutShotClient
      sellable={sellable}
      plans={plans.map((x) => ({ id: x.id, interval_weeks: x.interval_weeks, packs_per_cycle: x.packs_per_cycle, price_paise: x.price_paise, shipping_paise: x.shipping_paise }))}
      product={p ? { ingredients: p.ingredients || '', nutrition: p.nutrition_json || {}, usage: p.usage_instructions || '' } : null}
      initialPackKey={initialPackKey}
    />
  );
}
