-- Refund policy 8.2: "Credits from a refunded purchase are removed from your Account."
-- A Stripe refund (re_…) or a lost dispute (du_…) takes back the credits of that payment, once per refund/dispute,
-- never below zero (credits already used stay used). Recorded as a signed admin_adjust row with the Stripe id as ref.
-- Additive only: one function + one partial unique index.

create unique index if not exists credit_ledger_reversal_once on public.credit_ledger (ref)
  where kind = 'admin_adjust' and (ref like 're\_%' or ref like 'du\_%');

create or replace function public.revoke_purchase_credits(p_user uuid, p_amount int, p_ref text, p_description text)
returns int language plpgsql security definer set search_path = '' as $$
declare v_balance int; v_take int;
begin
  if p_amount is null or p_amount <= 0 or p_ref is null or p_ref !~ '^(re|du)_' then raise exception 'invalid_reversal'; end if;
  select balance into v_balance from public.wallets where user_id = p_user for update;
  if not found then return 0; end if;
  if exists (select 1 from public.credit_ledger where kind = 'admin_adjust' and ref = p_ref) then return 0; end if;
  v_take := least(p_amount, greatest(v_balance, 0));
  update public.wallets set balance = balance - v_take, updated_at = now() where user_id = p_user returning balance into v_balance;
  insert into public.credit_ledger (user_id, kind, amount, balance_after, status, description, ref)
       values (p_user, 'admin_adjust', -v_take, v_balance, 'settled', p_description, p_ref);
  return v_take;
end $$;

revoke all on function public.revoke_purchase_credits(uuid, int, text, text) from public, anon, authenticated;
