-- Internal accounts (the owner's own account): a permanent plan with no Stripe subscription, kept out of sales,
-- revenue and analytics reports. Additive only: one column, default false, so nothing changes for anyone else.
-- Users cannot set it: subscriptions has no INSERT/UPDATE policy for users (RLS), only the service role writes it.
alter table public.subscriptions add column if not exists internal boolean not null default false;
comment on column public.subscriptions.internal is
  'Internal account (owner/staff): permanent plan, no Stripe charge, monthly credits like the plan, excluded from sales/revenue/analytics reports. Set by the service role only.';
