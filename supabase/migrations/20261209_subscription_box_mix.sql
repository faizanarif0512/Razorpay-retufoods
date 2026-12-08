-- Per-week pack mix for subscription boxes, and plan changes from the next box
alter table public.subscriptions
  add column if not exists box_mix jsonb,
  add column if not exists next_box_mix jsonb,
  add column if not exists pending_plan_id text; -- plain text: a second foreign key to subscription_plans would make plan embeds ambiguous
comment on column public.subscriptions.box_mix is 'Usual mix: one six-pack variant id per week of the box (length = plan packs_per_cycle)';
comment on column public.subscriptions.next_box_mix is 'One-off mix for the next box only; cleared once that box is created';
comment on column public.subscriptions.pending_plan_id is 'Plan to switch to from the next box (Razorpay change scheduled at cycle end)';
