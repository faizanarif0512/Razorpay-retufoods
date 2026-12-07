import { unstable_cache, revalidateTag } from 'next/cache';
import { getSupabase } from './supabase';

// Site-wide switches stored in public.site_settings and set from the admin dashboard.
const TAG = 'site-settings';

async function readSetting(key: string): Promise<unknown> {
  const { data, error } = await getSupabase().from('site_settings').select('value').eq('key', key).maybeSingle();
  if (error) {
    // Table not created yet (e.g. an older database): treat every switch as off
    console.error('[SITE SETTINGS READ ERROR]', error.message);
    return null;
  }
  return data?.value ?? null;
}

// Cached for 60s and cleared the moment an admin changes it
const cachedComingSoon = unstable_cache(async () => (await readSetting('coming_soon')) === true, ['coming_soon'], {
  tags: [TAG],
  revalidate: 60,
});

export async function isComingSoon(): Promise<boolean> {
  try {
    return await cachedComingSoon();
  } catch {
    return false;
  }
}

export async function setComingSoon(on: boolean, adminEmail: string): Promise<void> {
  const { error } = await getSupabase()
    .from('site_settings')
    .upsert({ key: 'coming_soon', value: on, updated_at: new Date().toISOString(), updated_by: adminEmail });
  if (error) throw new Error(error.message);
  revalidateTag(TAG);
}
