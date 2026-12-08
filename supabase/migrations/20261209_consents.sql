-- Evidence of consent under the DPDP Act: append-only, one row per change, never overwritten.
create table if not exists public.consents (
  id bigint generated always as identity primary key,
  customer_id text not null,
  purpose text not null check (purpose in ('terms_and_privacy','marketing_email','marketing_whatsapp','marketing_sms','analytics_cookies')),
  granted boolean not null,
  policy_version text not null,
  channel text not null default 'web' check (channel in ('web','whatsapp','sms','email','form','admin')),
  source text,
  created_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
create index if not exists consents_customer_idx on public.consents (customer_id, purpose, created_at desc);
alter table public.consents enable row level security;
revoke all on public.consents from anon, authenticated;

-- Append-only: rows can be added, never changed or removed (a withdrawal is a new row)
create or replace function public.consents_append_only() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'consents is append-only';
end $$;
revoke all on function public.consents_append_only() from public, anon, authenticated;
drop trigger if exists consents_no_update on public.consents;
create trigger consents_no_update before update or delete on public.consents for each row execute function public.consents_append_only();

-- Carry over existing email marketing choices as first rows
insert into public.consents (customer_id, purpose, granted, policy_version, channel, source, created_at)
select id, 'marketing_email', marketing_opt_in, '2026-12-08', 'web', coalesce(marketing_opt_in_source, 'migrated'),
       coalesce(case when marketing_opt_in then marketing_opt_in_at else marketing_opt_out_at end, now())
from public.customers
where marketing_opt_in or marketing_opt_out_at is not null;
