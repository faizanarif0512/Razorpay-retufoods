-- Admin roles: owner (master control) and ops (operations only)
update public.admin_users set role = 'owner' where role not in ('owner', 'ops');
alter table public.admin_users drop constraint if exists admin_users_role_check;
alter table public.admin_users add constraint admin_users_role_check check (role in ('owner', 'ops'));
alter table public.admin_users alter column role set default 'ops';

-- Server-side admin sessions: revocable, with idle and absolute expiry
create table if not exists public.admin_sessions (
  id text primary key,
  admin_id text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  ip_address text,
  user_agent text
);
create index if not exists admin_sessions_admin_idx on public.admin_sessions (admin_id) where revoked_at is null;
alter table public.admin_sessions enable row level security;
revoke all on public.admin_sessions from anon, authenticated;
alter table public.admin_sessions add constraint admin_sessions_admin_id_fkey foreign key (admin_id) references public.admin_users(id) on delete cascade;
