-- Two-step verification (TOTP authenticator app) for the admin login
alter table public.admin_users
  add column if not exists totp_secret text,
  add column if not exists totp_enabled boolean not null default false,
  add column if not exists totp_last_step bigint;
