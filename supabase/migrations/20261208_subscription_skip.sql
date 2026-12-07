-- "Skip next delivery": the subscription is paused on Razorpay and resumed automatically
-- by the daily job (/api/cron/resume-skipped) once the skipped charge date has passed.
alter table public.subscriptions add column if not exists skip_resume_at timestamptz;
alter table public.subscriptions add column if not exists skipped_charge_at timestamptz;
create index if not exists subscriptions_skip_resume_idx on public.subscriptions (skip_resume_at) where skip_resume_at is not null;
