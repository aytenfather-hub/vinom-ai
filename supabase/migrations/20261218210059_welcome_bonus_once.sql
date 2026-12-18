-- =====================================================================================
-- Onboarding welcome gift: at most once per account.
-- The server grants it with ref 'welcome:<user id>'; one 'bonus' ledger row per ref makes a
-- second grant fail inside grant_credits' transaction, so the wallet is never credited twice.
-- =====================================================================================
create unique index if not exists credit_ledger_bonus_once on public.credit_ledger (ref)
  where kind = 'bonus' and ref is not null;
