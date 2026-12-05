-- Forgot-password links. Only a SHA-256 hash of each token is stored, so a database
-- read cannot be turned into a working reset link.
create table if not exists public.password_resets (
  token_hash text primary key,
  customer_id text not null references public.customers(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists password_resets_customer_idx on public.password_resets(customer_id);
alter table public.password_resets enable row level security;

-- Sessions issued before this moment stop working, so a reset signs out every device.
alter table public.customers add column if not exists password_changed_at timestamptz;
