-- One-time backup codes for admin two-step sign-in (used when the authenticator phone is lost).
-- Only a SHA-256 of each code is stored; the codes are shown once, when created.
create table if not exists public.admin_recovery_codes (
  id bigint generated always as identity primary key,
  admin_id text not null references public.admin_users(id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists admin_recovery_codes_admin_idx on public.admin_recovery_codes (admin_id) where used_at is null;
alter table public.admin_recovery_codes enable row level security;
revoke all on public.admin_recovery_codes from anon, authenticated;
