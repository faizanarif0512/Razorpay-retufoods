-- Indexes for every column the app filters, searches or sorts on.
-- Small lookup tables (plans, products, packs, settings: under 10 rows) are left unindexed: a scan is faster.
create extension if not exists pg_trgm with schema extensions;

create index if not exists orders_created_at_idx on public.orders (created_at desc);                 -- all order list sorts, export date range, analytics
create index if not exists orders_fulfilment_status_idx on public.orders (fulfilment_status);         -- status filter, dashboard counts, editable boxes
create index if not exists orders_cancellation_status_idx on public.orders (cancellation_status) where cancellation_status is not null; -- cancellation requests
create index if not exists orders_postal_code_prefix_idx on public.orders (shipping_postal_code text_pattern_ops); -- export "PIN starts with"
-- Admin order search matches text anywhere in these fields (ILIKE '%term%')
create index if not exists orders_name_trgm_idx on public.orders using gin (customer_name extensions.gin_trgm_ops);
create index if not exists orders_email_trgm_idx on public.orders using gin (customer_email extensions.gin_trgm_ops);
create index if not exists orders_phone_trgm_idx on public.orders using gin (customer_phone extensions.gin_trgm_ops);
create index if not exists orders_reference_trgm_idx on public.orders using gin (order_reference extensions.gin_trgm_ops);
create index if not exists orders_payment_id_trgm_idx on public.orders using gin (razorpay_payment_id extensions.gin_trgm_ops);
create index if not exists customers_created_at_idx on public.customers (created_at);                -- analytics, sign-up lists
create index if not exists subscriptions_created_at_idx on public.subscriptions (created_at desc);    -- subscription lists
create index if not exists audit_logs_actor_created_idx on public.audit_logs (actor_type, created_at desc); -- activity log
create index if not exists refunds_razorpay_refund_id_idx on public.refunds (razorpay_refund_id);    -- refund webhooks
create index if not exists payment_attempts_order_id_idx on public.payment_attempts (order_id);       -- attempts per order

-- Exact duplicates of unique indexes on the same column (they only slow writes)
drop index if exists public.idx_customers_email;
drop index if exists public.idx_orders_ref;
drop index if exists public.idx_products_slug;
