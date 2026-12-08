-- Marketing consent on customers, and admin campaign drafts
alter table public.customers
  add column if not exists marketing_opt_in boolean not null default false,
  add column if not exists marketing_opt_in_at timestamptz,
  add column if not exists marketing_opt_in_source text,
  add column if not exists marketing_opt_out_at timestamptz;

create table if not exists public.marketing_campaigns (
  id text primary key,
  subject text not null default '',
  preheader text not null default '',
  heading text not null default '',
  body text not null default '',
  cta_label text not null default '',
  cta_url text not null default '',
  status text not null default 'draft' check (status in ('draft','sending','sent')),
  recipients int not null default 0,
  sent_count int not null default 0,
  failed_count int not null default 0,
  provider text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table public.marketing_campaigns enable row level security;
revoke all on public.marketing_campaigns from anon, authenticated;
create index if not exists customers_marketing_opt_in_idx on public.customers (marketing_opt_in) where marketing_opt_in;
