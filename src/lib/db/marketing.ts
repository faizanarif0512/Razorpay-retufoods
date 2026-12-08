import crypto from 'crypto';
import { getSupabase } from './supabase';
import { recordConsent } from './consents';
import { sendTransactionalEmail } from '../notifications/email';

// Marketing consent + campaign drafts. Emails go through the same sender as order emails
// (SMTP today; set EMAIL_PROVIDER=resend later and nothing here changes).

const SECRET = process.env.CUSTOMER_SESSION_SECRET || process.env.ADMIN_SESSION_SECRET || 'dev_customer_session_secret_min_32_chars!';
// Never run production on the development fallback secret
if (process.env.NODE_ENV === 'production' && process.env.VERCEL && SECRET.startsWith('dev_')) {
  throw new Error('Session secret is not configured');
}
const SITE = (process.env.NEXT_PUBLIC_STORE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://retu-store.vercel.app').replace(/\/$/, '');

function check<T>(res: { data: T; error: any }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

// ---- Consent ----

/** Record a yes (or an explicit no). A "yes" from a form never overrides a later unsubscribe unless ticked again. */
export async function setMarketingConsent(customerId: string, optIn: boolean, source: string): Promise<void> {
  // Evidence row first (append-only), then the quick-lookup fields on the customer
  await recordConsent(customerId, 'marketing_email', optIn, source, source === 'unsubscribe_link' ? 'email' : 'web');
  const now = new Date().toISOString();
  check(
    await getSupabase()
      .from('customers')
      .update(
        optIn
          ? { marketing_opt_in: true, marketing_opt_in_at: now, marketing_opt_in_source: source, marketing_opt_out_at: null }
          : { marketing_opt_in: false, marketing_opt_out_at: now }
      )
      .eq('id', customerId)
  );
}

export async function getMarketingConsent(customerId: string): Promise<boolean> {
  const row = check(await getSupabase().from('customers').select('marketing_opt_in').eq('id', customerId).maybeSingle()) as any;
  return !!row?.marketing_opt_in;
}

const sign = (id: string) => crypto.createHmac('sha256', SECRET).update(`unsub:${id}`).digest('base64url').slice(0, 32);

export function unsubscribeUrl(customerId: string): string {
  return `${SITE}/api/marketing/unsubscribe?c=${encodeURIComponent(customerId)}&t=${sign(customerId)}`;
}

export function verifyUnsubscribe(customerId: string, token: string): boolean {
  const a = Buffer.from(sign(customerId));
  const b = Buffer.from(String(token || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---- Campaigns ----

export interface Campaign {
  id: string;
  subject: string;
  preheader: string;
  heading: string;
  body: string;
  cta_label: string;
  cta_url: string;
  status: 'draft' | 'sending' | 'sent';
  recipients: number;
  sent_count: number;
  failed_count: number;
  provider: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  sent_at: string | null;
}

const EDITABLE = ['subject', 'preheader', 'heading', 'body', 'cta_label', 'cta_url'] as const;

export async function listCampaigns(): Promise<Campaign[]> {
  return check(await getSupabase().from('marketing_campaigns').select('*').order('updated_at', { ascending: false }).limit(50)) as Campaign[];
}

export async function getCampaign(id: string): Promise<Campaign | null> {
  return check(await getSupabase().from('marketing_campaigns').select('*').eq('id', id).maybeSingle()) as Campaign | null;
}

export async function saveDraft(input: Partial<Campaign> & { id?: string }, adminEmail: string): Promise<Campaign> {
  const fields: Record<string, any> = { updated_at: new Date().toISOString() };
  for (const k of EDITABLE) if (typeof input[k] === 'string') fields[k] = String(input[k]).slice(0, k === 'body' ? 20000 : 300);
  if (fields.cta_url && !/^https?:\/\//i.test(fields.cta_url)) throw new Error('Button link must start with https://');
  const sb = getSupabase();
  if (input.id) {
    const existing = await getCampaign(input.id);
    if (!existing) throw new Error('Draft not found');
    if (existing.status !== 'draft') throw new Error('This campaign was already sent and can no longer be edited');
    check(await sb.from('marketing_campaigns').update(fields).eq('id', input.id));
    return (await getCampaign(input.id))!;
  }
  const id = `cmp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  check(await sb.from('marketing_campaigns').insert({ id, ...fields, created_by: adminEmail }));
  return (await getCampaign(id))!;
}

export async function deleteDraft(id: string): Promise<void> {
  check(await getSupabase().from('marketing_campaigns').delete().eq('id', id).eq('status', 'draft'));
}

export async function getAudience(): Promise<{ id: string; name: string; email: string }[]> {
  return check(
    await getSupabase().from('customers').select('id, name, email').eq('marketing_opt_in', true).eq('is_active', true).order('created_at').limit(5000)
  ) as any[];
}

export async function audienceStats() {
  const sb = getSupabase();
  const [optIn, total] = await Promise.all([
    sb.from('customers').select('id', { count: 'exact', head: true }).eq('marketing_opt_in', true).eq('is_active', true),
    sb.from('customers').select('id', { count: 'exact', head: true }).eq('is_active', true),
  ]);
  return { subscribed: optIn.count ?? 0, customers: total.count ?? 0 };
}

export { renderCampaign } from '../marketingTemplate';
import { renderCampaign } from '../marketingTemplate';

function marketingSend(to: { id: string; name: string; email: string }, c: Campaign) {
  const unsub = unsubscribeUrl(to.id);
  const { subject, html, text } = renderCampaign(c, { name: to.name, unsubscribe: unsub });
  return sendTransactionalEmail({
    to: to.email,
    subject,
    html,
    text,
    from: process.env.MARKETING_FROM_ADDRESS || undefined,
    headers: { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  });
}

export async function sendTest(id: string, to: string): Promise<{ success: boolean; error?: string }> {
  const c = await getCampaign(id);
  if (!c) throw new Error('Draft not found');
  if (!c.subject.trim() || !c.body.trim()) throw new Error('Add a subject and a message first');
  const r = await marketingSend({ id: 'test', name: 'Test', email: to }, { ...c, subject: `[Test] ${c.subject}` });
  return { success: r.success, error: r.error };
}

const providerName = () => (process.env.EMAIL_PROVIDER === 'resend' ? 'resend' : process.env.SMTP_HOST ? 'smtp' : 'console');

/** Sends to every opted-in customer, a few at a time, and records the result. */
export async function sendCampaign(id: string): Promise<Campaign> {
  const sb = getSupabase();
  const c = await getCampaign(id);
  if (!c) throw new Error('Draft not found');
  if (c.status !== 'draft') throw new Error('This campaign was already sent');
  if (!c.subject.trim() || !c.body.trim()) throw new Error('Add a subject and a message first');

  // Claim it so a double click can't send twice
  const claimed = check(
    await sb.from('marketing_campaigns').update({ status: 'sending', updated_at: new Date().toISOString(), provider: providerName() }).eq('id', id).eq('status', 'draft').select('id')
  ) as any[];
  if (!claimed.length) throw new Error('This campaign is already being sent');

  const audience = await getAudience();
  await sb.from('marketing_campaigns').update({ recipients: audience.length }).eq('id', id);

  let sent = 0;
  let failed = 0;
  const BATCH = 3; // gentle on Gmail SMTP limits
  for (let i = 0; i < audience.length; i += BATCH) {
    const results = await Promise.all(audience.slice(i, i + BATCH).map((r) => marketingSend(r, c).catch((e) => ({ success: false, error: String(e) }))));
    for (const r of results) r.success ? sent++ : failed++;
    if (i + BATCH < audience.length) await new Promise((res) => setTimeout(res, 400));
  }

  check(
    await sb
      .from('marketing_campaigns')
      .update({ status: 'sent', sent_count: sent, failed_count: failed, sent_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', id)
  );
  return (await getCampaign(id))!;
}
