import { getSupabase } from './supabase';

// Consent evidence (DPDP Act): every change is a new row in `consents`; rows are never updated or deleted.
// Bump POLICY_VERSION whenever the Terms or Privacy Policy change materially.
export const POLICY_VERSION = '2026-12-07';

export type ConsentPurpose = 'terms_and_privacy' | 'marketing_email' | 'marketing_whatsapp' | 'marketing_sms' | 'analytics_cookies';
export type ConsentChannel = 'web' | 'whatsapp' | 'sms' | 'email' | 'form' | 'admin';

export async function recordConsent(
  customerId: string,
  purpose: ConsentPurpose,
  granted: boolean,
  source: string,
  channel: ConsentChannel = 'web'
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await getSupabase().from('consents').insert({
    customer_id: customerId,
    purpose,
    granted,
    policy_version: POLICY_VERSION,
    channel,
    source: source.slice(0, 60),
    created_at: now,
    withdrawn_at: granted ? null : now,
  });
  if (error) throw new Error(error.message);
}

/** Records acceptance of the Terms and Privacy Policy (and the 18+ confirmation). */
export const recordTermsAcceptance = (customerId: string, source: string) => recordConsent(customerId, 'terms_and_privacy', true, source);

/** Latest state per purpose for one customer */
export async function currentConsents(customerId: string): Promise<Record<string, { granted: boolean; at: string; version: string }>> {
  const { data, error } = await getSupabase()
    .from('consents')
    .select('purpose, granted, created_at, policy_version')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  const out: Record<string, { granted: boolean; at: string; version: string }> = {};
  for (const r of data || []) if (!out[r.purpose]) out[r.purpose] = { granted: r.granted, at: r.created_at, version: r.policy_version };
  return out;
}
