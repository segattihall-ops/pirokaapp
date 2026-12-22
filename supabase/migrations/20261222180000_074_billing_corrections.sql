-- 074: Billing corrections (Dec 22, 2026) — period identity on sales, automatic founding
-- courtesy tracking, and the refund/chargeback structure ready for a future processor.
-- Idempotent; service-role access only. BILLING_ENABLED stays off; nothing here charges anyone.

-- The period the member picked at checkout (week/month/quarter/half) is stamped on the
-- account when the checkout is confirmed, and copied onto each sale so receipts can show
-- the real period instead of a fixed "1 month".
alter table public.users add column if not exists billing_period text
  check (billing_period in ('week','month','quarter','half'));
alter table public.payments add column if not exists period text
  check (period in ('week','month','quarter','half'));

comment on column public.users.billing_period is 'Period chosen at the last confirmed checkout; copied onto each payment row by the sale webhook.';
comment on column public.payments.period is 'Billing period this sale paid for (week/month/quarter/half), stamped at sale time.';

-- Automatic founding courtesy: founding waitlist members get 2 free months with no code.
-- One row per member, written the first time the courtesy is granted, so it never re-grants.
create table if not exists public.founding_benefits (
  user_id     uuid primary key references public.users(id) on delete cascade,
  granted_at  timestamptz not null default now(),
  comp_until  timestamptz not null
);

comment on table public.founding_benefits is 'One-time automatic founding courtesy (2 free months) grant record. Presence of a row means the courtesy was already given.';

alter table public.founding_benefits enable row level security;
revoke all on public.founding_benefits from anon, authenticated;

-- Refund / chargeback structure. Rows land here when the approved processor reports a
-- refund or a dispute; until a processor is wired, the table simply stays empty and the
-- admin revenue screen reads it. provider_event_id is the idempotency key (processors retry).
create table if not exists public.payment_disputes (
  id                bigserial primary key,
  payment_id        text,
  user_id           uuid references public.users(id) on delete set null,
  provider          text not null default 'paypal',
  kind              text not null check (kind in ('refund','chargeback')),
  status            text not null default 'opened'
                    check (status in ('opened','under_review','won','lost','refunded','closed')),
  amount            numeric(10,2),
  currency          text not null default 'USD',
  reason            text,
  provider_event_id text unique,
  raw               jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  resolved_at       timestamptz
);
create index if not exists idx_payment_disputes_user on public.payment_disputes (user_id);
create index if not exists idx_payment_disputes_status on public.payment_disputes (status);

comment on table public.payment_disputes is 'Refunds and chargebacks reported by the payment processor. Written by lib/billing/disputes-server recordPaymentDispute when processor webhooks are connected.';

alter table public.payment_disputes enable row level security;
revoke all on public.payment_disputes from anon, authenticated;
