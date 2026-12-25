-- Free trial credits (owner decision, December 2026): a Free account gets 50 credits ONCE, after its email is
-- confirmed. They expire 30 days after they are granted and never renew; the 10-a-day grant stops (the server
-- stops calling grant_daily_credits while the switch credits.trial_v1 is on). The one-time welcome gift is part
-- of the 50, not on top: an account that already got the gift gets no trial. Trial credits are spent before
-- paid credits, and paid credits never expire with the trial. Existing balances are never changed.
--
-- Additive only: new columns default to "no trial", new table, new functions, two triggers on credit_holds.
-- reserve_credits / capture_credits / release_credits are NOT changed: the triggers keep the trial share in step.

-- ------------------------------------------------------------------ wallet: the trial share of the balance
alter table public.wallets
  add column if not exists trial_balance int not null default 0 check (trial_balance >= 0),
  add column if not exists trial_granted_at timestamptz,
  add column if not exists trial_expires_at timestamptz;
comment on column public.wallets.trial_balance is 'Part of balance that is free trial credit (spent first, removed when trial_expires_at passes).';

-- each hold remembers how much of it came from the trial, so a refund gives the trial share back
alter table public.credit_holds add column if not exists trial_amount int not null default 0 check (trial_amount >= 0);

-- one trial per person: per account, and per normalised email (Gmail dots and +tags, lower case)
create table if not exists public.credit_trials (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  email_canon text not null unique,
  amount      int not null,
  ip          inet,
  device_id   text,
  granted_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  expired_at  timestamptz,
  expired_amount int
);
create index if not exists credit_trials_expires_idx on public.credit_trials (expires_at) where expired_at is null;
alter table public.credit_trials enable row level security;
drop policy if exists credit_trials_admin_read on public.credit_trials;
create policy credit_trials_admin_read on public.credit_trials for select using ((select private.is_admin()));

-- trial emails go through billing_reminders (one row per kind + ref = sent once)
alter table public.billing_reminders drop constraint if exists billing_reminders_kind_check;
alter table public.billing_reminders add constraint billing_reminders_kind_check
  check (kind in ('renewal', 'trial_ending', 'low_credits', 'credits_out', 'trial_credits_ending', 'trial_credits_expired', 'trial_credits_out'));

-- ------------------------------------------------------------------ spend trial first (trigger on every new hold)
create or replace function private.trial_on_hold() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_trial int; v_exp timestamptz; v_take int;
begin
  select trial_balance, trial_expires_at into v_trial, v_exp from public.wallets where user_id = new.user_id for update;
  if coalesce(v_trial, 0) > 0 and v_exp > now() then
    v_take := least(v_trial, new.amount);
    update public.wallets set trial_balance = trial_balance - v_take where user_id = new.user_id;
    new.trial_amount := v_take;
  end if;
  return new;
end $$;

drop trigger if exists credit_holds_trial_first on public.credit_holds;
create trigger credit_holds_trial_first before insert on public.credit_holds
  for each row execute function private.trial_on_hold();

-- refund (hold released): the trial share goes back to the trial. If the trial has ended meanwhile,
-- expire_trial_credits removes it on its next run (it acts on any trial_balance past the end date).
create or replace function private.trial_on_release() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'held' and new.status = 'released' and new.trial_amount > 0 then
    update public.wallets set trial_balance = trial_balance + new.trial_amount where user_id = new.user_id;
  end if;
  return new;
end $$;

drop trigger if exists credit_holds_trial_refund on public.credit_holds;
create trigger credit_holds_trial_refund after update of status on public.credit_holds
  for each row execute function private.trial_on_release();

-- ------------------------------------------------------------------ grant (once per person)
-- Normalised email: lower case; for Gmail/Googlemail, dots and +tags removed; elsewhere only the +tag removed.
create or replace function private.email_canon(p_email text) returns text
language sql immutable set search_path = '' as $$
  with e as (select lower(trim(p_email)) as m)
  select case
    when split_part(m, '@', 2) in ('gmail.com', 'googlemail.com')
      then replace(split_part(split_part(m, '@', 1), '+', 1), '.', '') || '@gmail.com'
    else split_part(split_part(m, '@', 1), '+', 1) || '@' || split_part(m, '@', 2)
  end from e
$$;

-- Returns the credits granted now (0 = nothing to do) or raises:
--   trial_not_free (paid plan), trial_gift_taken (welcome gift or trial already received by this account),
--   trial_email_used (another account with the same person's email got one), trial_network_limit (this network
--   or browser already opened p_peer_limit trial accounts in the last 30 days).
-- The caller (server) checks first that the email is confirmed, not disposable, and not flagged by the sign-up guard.
create or replace function public.grant_trial_credits(p_user uuid, p_email text, p_amount int, p_days int, p_peer_limit int default 2)
returns int language plpgsql security definer set search_path = '' as $$
declare v_plan text; v_canon text; v_ip inet; v_dev text; v_peers int; v_balance int; v_exp timestamptz;
begin
  if p_amount is null or p_amount <= 0 or p_days is null or p_days <= 0 then raise exception 'invalid_amount'; end if;
  if exists (select 1 from public.credit_trials where user_id = p_user) then return 0; end if;
  select plan_id::text into v_plan from public.subscriptions where user_id = p_user;
  if coalesce(v_plan, 'free') <> 'free' then raise exception 'trial_not_free' using errcode = 'P0001'; end if;
  if exists (select 1 from public.credit_ledger where user_id = p_user and kind = 'bonus' and ref = 'welcome:' || p_user::text) then
    raise exception 'trial_gift_taken' using errcode = 'P0001';
  end if;
  v_canon := private.email_canon(p_email);
  if exists (select 1 from public.credit_trials where email_canon = v_canon) then
    raise exception 'trial_email_used' using errcode = 'P0001';
  end if;
  select ip, device_id into v_ip, v_dev from public.signup_events where user_id = p_user order by created_at limit 1;
  if v_ip is not null or v_dev is not null then
    select count(*) into v_peers from public.credit_trials t
     where t.granted_at > now() - interval '30 days'
       and ((v_ip is not null and t.ip = v_ip) or (v_dev is not null and t.device_id = v_dev));
    if v_peers >= coalesce(p_peer_limit, 2) then raise exception 'trial_network_limit' using errcode = 'P0001'; end if;
  end if;

  v_exp := now() + make_interval(days => p_days);
  insert into public.credit_trials (user_id, email_canon, amount, ip, device_id, expires_at)
       values (p_user, v_canon, p_amount, v_ip, v_dev, v_exp);
  update public.wallets set balance = balance + p_amount, trial_balance = trial_balance + p_amount,
         trial_granted_at = now(), trial_expires_at = v_exp, updated_at = now()
   where user_id = p_user returning balance into v_balance;
  if not found then raise exception 'wallet_not_found'; end if;
  insert into public.credit_ledger (user_id, kind, amount, balance_after, status, description, ref)
       values (p_user, 'bonus', p_amount, v_balance, 'settled', 'Free trial credits · expire ' || to_char(v_exp at time zone 'utc', 'YYYY-MM-DD'), 'trial:' || p_user::text);
  return p_amount;
end $$;

-- ------------------------------------------------------------------ expiry (daily cron)
-- Removes what is left of every trial whose end date has passed (never more than the balance), with a ledger
-- row each. Returns one row per wallet changed, for the "your trial ended" email. Safe to run any number of times.
create or replace function public.expire_trial_credits()
returns table (user_id uuid, amount int, first_time boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare w record; v_take int; v_balance int; v_first boolean;
begin
  for w in select x.user_id, x.trial_balance, x.balance from public.wallets x
            where x.trial_balance > 0 and x.trial_expires_at is not null and x.trial_expires_at <= now()
            for update
  loop
    v_take := least(w.trial_balance, greatest(w.balance, 0));
    update public.wallets set balance = balance - v_take, trial_balance = 0, updated_at = now()
     where wallets.user_id = w.user_id returning balance into v_balance;
    if v_take > 0 then
      insert into public.credit_ledger (user_id, kind, amount, balance_after, status, description, ref)
           values (w.user_id, 'admin_adjust', -v_take, v_balance, 'settled', 'Free trial credits expired', 'trial_expired:' || w.user_id::text || ':' || extract(epoch from now())::bigint);
    end if;
    update public.credit_trials t set expired_at = coalesce(t.expired_at, now()), expired_amount = coalesce(t.expired_amount, 0) + v_take
     where t.user_id = w.user_id returning (t.expired_amount = v_take) into v_first;
    user_id := w.user_id; amount := v_take; first_time := coalesce(v_first, true);
    return next;
  end loop;
  -- trials that ended with nothing left still get closed (no email: there was nothing to lose)
  update public.credit_trials t set expired_at = now(), expired_amount = 0
   where t.expired_at is null and t.expires_at <= now();
end $$;

revoke all on function public.grant_trial_credits(uuid, text, int, int, int) from public, anon, authenticated;
revoke all on function public.expire_trial_credits() from public, anon, authenticated;
revoke all on function private.email_canon(text) from public, anon, authenticated;
grant execute on function public.grant_trial_credits(uuid, text, int, int, int) to service_role;
grant execute on function public.expire_trial_credits() to service_role;

-- the switch (on): with it off, the server goes back to the 10-a-day grant and sends no trial emails
insert into public.feature_flags (key, enabled, rollout_pct, description)
values ('credits.trial_v1', true, 100, 'Free trial: 50 credits once after email confirmation, expire after 30 days, no daily grant')
on conflict (key) do nothing;
