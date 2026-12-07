-- Site-wide switches set from the admin dashboard (e.g. Coming Soon mode).
-- Server-only: RLS on with no policies, public roles revoked.
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;
insert into public.site_settings (key, value) values ('coming_soon', 'false'::jsonb) on conflict (key) do nothing;
