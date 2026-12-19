-- =====================================================================================
-- Admin user tools on real data (night part 0a):
--   * admin_list_users: search / filter / page over auth.users + profiles + wallets + subscriptions
--   * admin_grant_credits: grant or deduct with a written reason, optional daily cap per admin, audited
--   * admin_set_plan: switch a subscription's plan without Stripe (staging, comps), audited
--   * admin_set_status: suspend / ban / reactivate, audited
-- All are service-role only; the API checks admin + 2FA before calling them.
-- =====================================================================================

create or replace function public.admin_list_users(p_q text, p_status text, p_plan text, p_role text, p_page int, p_size int)
returns table (id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz, username text, display_name text,
               role public.user_role, status public.user_status, plan_id public.plan_id, balance int, total bigint)
language sql stable security definer set search_path = '' as $$
  with f as (
    select u.id, u.email::text as email, u.created_at, u.last_sign_in_at, p.username, p.display_name, p.role, p.status,
           coalesce(s.plan_id, 'free'::public.plan_id) as plan_id, coalesce(w.balance, 0) as balance
      from auth.users u
      join public.profiles p on p.user_id = u.id
      left join public.subscriptions s on s.user_id = u.id
      left join public.wallets w on w.user_id = u.id
     where p.status <> 'deleted'
       and (coalesce(p_q, '') = ''
            or u.email ilike '%' || p_q || '%' or p.username ilike '%' || p_q || '%' or p.display_name ilike '%' || p_q || '%'
            or u.id::text = p_q)
       and (coalesce(p_status, '') = '' or p.status::text = p_status)
       and (coalesce(p_plan, '') = '' or coalesce(s.plan_id, 'free'::public.plan_id)::text = p_plan)
       and (coalesce(p_role, '') = '' or p.role::text = p_role)
  )
  select f.*, count(*) over () as total
    from f
   order by f.created_at desc
   limit greatest(1, least(p_size, 100)) offset greatest(0, (greatest(p_page, 1) - 1) * greatest(1, least(p_size, 100)));
$$;

-- Grant (+) or deduct (−) credits. p_cap: max credits one admin may GRANT per UTC day (null = no cap).
create or replace function public.admin_grant_credits(p_actor uuid, p_user uuid, p_amount int, p_reason text, p_cap int default null)
returns table (code text, balance int, granted_today int)
language plpgsql security definer set search_path = '' as $$
declare v_today int; v_balance int;
begin
  if p_amount = 0 or abs(p_amount) > 100000 then return query select 'invalid_amount'::text, null::int, null::int; return; end if;
  if coalesce(length(trim(p_reason)), 0) < 3 then return query select 'reason_required'::text, null::int, null::int; return; end if;
  if not exists (select 1 from public.profiles where user_id = p_actor and role = 'admin') then
    return query select 'forbidden'::text, null::int, null::int; return;
  end if;
  perform pg_advisory_xact_lock(hashtext('vinom.admin_grant'), hashtext(p_actor::text));
  select coalesce(sum(amount), 0) into v_today
    from public.credit_ledger
   where actor_id = p_actor and kind = 'admin_adjust' and amount > 0
     and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  if p_amount > 0 and p_cap is not null and v_today + p_amount > p_cap then
    perform public.raise_admin_alert('admin_grant_cap', 'warning', 'An admin reached the daily credit grant cap',
      jsonb_build_object('actor', p_actor, 'cap', p_cap, 'granted_today', v_today, 'blocked', p_amount),
      'admin_grant_cap:' || p_actor::text || ':' || to_char(now() at time zone 'utc', 'YYYY-MM-DD'));
    return query select 'daily_cap'::text, null::int, v_today; return;
  end if;
  v_balance := public.grant_credits(p_user, p_amount, 'admin_adjust', 'Admin adjustment · ' || trim(p_reason), null, p_actor);
  return query select 'ok'::text, v_balance, v_today + greatest(p_amount, 0);
end $$;

create or replace function public.admin_set_plan(p_actor uuid, p_user uuid, p_plan public.plan_id, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_from public.plan_id;
begin
  if coalesce(length(trim(p_reason)), 0) < 3 then return 'reason_required'; end if;
  if not exists (select 1 from public.profiles where user_id = p_actor and role = 'admin') then return 'forbidden'; end if;
  select plan_id into v_from from public.subscriptions where user_id = p_user for update;
  if not found then return 'no_subscription'; end if;
  if v_from = p_plan then return 'unchanged'; end if;
  update public.subscriptions
     set plan_id = p_plan, status = 'active', cancel_at_period_end = false,
         current_period_end = greatest(coalesce(current_period_end, now()), now() + interval '30 days')
   where user_id = p_user;
  insert into public.admin_audit_log (actor_id, action, target_type, target_id, reason, details)
       values (p_actor, 'user.plan', 'user', p_user::text, trim(p_reason), jsonb_build_object('from', v_from, 'to', p_plan, 'stripe', false));
  return 'ok';
end $$;

create or replace function public.admin_set_status(p_actor uuid, p_user uuid, p_status public.user_status, p_reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_from public.user_status; v_role public.user_role;
begin
  if p_status = 'deleted' then return 'invalid_status'; end if;
  if p_actor = p_user then return 'cannot_change_self'; end if;
  if p_status <> 'active' and coalesce(length(trim(p_reason)), 0) < 3 then return 'reason_required'; end if;
  if not exists (select 1 from public.profiles where user_id = p_actor and role = 'admin') then return 'forbidden'; end if;
  select status, role into v_from, v_role from public.profiles where user_id = p_user for update;
  if not found then return 'not_found'; end if;
  if v_role = 'admin' then return 'cannot_change_admin'; end if;
  if v_from = p_status then return 'unchanged'; end if;
  update public.profiles set status = p_status, updated_at = now() where user_id = p_user;
  insert into public.admin_audit_log (actor_id, action, target_type, target_id, reason, details)
       values (p_actor, case p_status when 'active' then 'user.reactivate' when 'banned' then 'user.ban' else 'user.suspend' end,
               'user', p_user::text, nullif(trim(coalesce(p_reason, '')), ''), jsonb_build_object('from', v_from, 'to', p_status));
  return 'ok';
end $$;

revoke all on function public.admin_list_users(text, text, text, text, int, int) from public, anon, authenticated;
revoke all on function public.admin_grant_credits(uuid, uuid, int, text, int) from public, anon, authenticated;
revoke all on function public.admin_set_plan(uuid, uuid, public.plan_id, text) from public, anon, authenticated;
revoke all on function public.admin_set_status(uuid, uuid, public.user_status, text) from public, anon, authenticated;
grant execute on function public.admin_list_users(text, text, text, text, int, int) to service_role;
grant execute on function public.admin_grant_credits(uuid, uuid, int, text, int) to service_role;
grant execute on function public.admin_set_plan(uuid, uuid, public.plan_id, text) to service_role;
grant execute on function public.admin_set_status(uuid, uuid, public.user_status, text) to service_role;

insert into public.app_settings (key, value, description) values
  ('admin.grant_daily_cap', 'null', 'Max credits one admin may grant per UTC day. null = no cap (staging). Production defaults to 2000 when this is null.')
on conflict (key) do nothing;
