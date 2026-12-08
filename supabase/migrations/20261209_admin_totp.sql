-- Two-step verification (TOTP authenticator app) for the admin login
alter table public.admin_users
  add column if not exists totp_secret text,
  add column if not exists totp_enabled boolean not null default false,
  add column if not exists totp_last_step bigint;

-- Several authenticator apps per admin account (one per person/device); all stay valid until removed
create table if not exists public.admin_authenticators (
  id text primary key,
  admin_id text not null references public.admin_users(id) on delete cascade,
  label text not null,
  secret text not null,
  last_used_step bigint,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  created_by text
);
create index if not exists admin_authenticators_admin_idx on public.admin_authenticators (admin_id);

-- One-time setup links the owner sends to a person (valid 24 hours, single use)
create table if not exists public.admin_authenticator_invites (
  token_hash text primary key,
  admin_id text not null references public.admin_users(id) on delete cascade,
  label text not null,
  secret text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_by text,
  created_at timestamptz not null default now()
);
alter table public.admin_authenticators enable row level security;
alter table public.admin_authenticator_invites enable row level security;
revoke all on public.admin_authenticators, public.admin_authenticator_invites from anon, authenticated;

insert into public.admin_authenticators (id, admin_id, label, secret, last_used_step, created_at)
select 'auth_' || id, id, 'First authenticator', totp_secret, totp_last_step, now()
from public.admin_users where totp_enabled and totp_secret is not null
on conflict (id) do nothing;
