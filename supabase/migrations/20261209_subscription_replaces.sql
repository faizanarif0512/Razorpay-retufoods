-- A new mandate (plan change or new payment method) replaces the old subscription from the next box.
-- Plain text on purpose: another foreign key here could make API embeds ambiguous.
alter table public.subscriptions add column if not exists replaces_subscription_id text;
