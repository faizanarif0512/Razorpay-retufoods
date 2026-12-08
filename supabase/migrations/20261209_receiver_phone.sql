-- Optional receiver's phone for delivery (when someone else receives the order)
alter table public.orders add column if not exists shipping_phone text;
alter table public.subscriptions add column if not exists shipping_phone text;
comment on column public.orders.shipping_phone is 'Receiver''s phone for delivery, when different from the account phone';
comment on column public.subscriptions.shipping_phone is 'Receiver''s phone for delivery, when different from the account phone';
