-- =====================================================================================
-- VINOM AI — sign-up guard: how many new accounts one network (IP) or one device may open per day.
--
-- Every sign-up attempt is recorded (email form before the account exists, Google on its first
-- sign-in). Over the limit: an email sign-up is refused; an account that Google already created
-- is kept but gets no welcome gift. Each block raises one admin alert per IP/device and day.
-- Admins can read the log; nothing here is visible to users. Server (service role) only.
-- =====================================================================================

create table public.signup_events (
  id         uuid primary key default gen_random_uuid(),
  ip         inet,
  device_id  text check (device_id is null or char_length(device_id) between 16 and 64),
  method     text not null check (method in ('email', 'google', 'apple', 'other')),
  user_id    uuid references auth.users(id) on delete set null,
  allowed    boolean not null,
  created_at timestamptz not null default now()
);
create index signup_events_ip_idx on public.signup_events (ip, created_at desc) where allowed;
create index signup_events_device_idx on public.signup_events (device_id, created_at desc) where allowed;
create index signup_events_user_idx on public.signup_events (user_id);
create index signup_events_created_idx on public.signup_events (created_at desc);
alter table public.signup_events enable row level security;
create policy signup_events_admin_read on public.signup_events for select using ((select private.is_admin()));

insert into public.app_settings (key, value, description) values
  ('signup.max_per_ip_day', '3', 'New accounts allowed from one IP address per 24 hours.'),
  ('signup.max_per_device_day', '2', 'New accounts allowed from one browser/device per 24 hours.')
on conflict (key) do nothing;

-- Record one attempt and say whether it is within the limits (counts allowed attempts in the last 24h).
-- One transaction-scoped lock for all sign-ups: low volume, and two parallel attempts can never both
-- squeeze in under the limit.
create or replace function public.signup_attempt(p_ip inet, p_device text, p_method text, p_user uuid default null)
returns table (allowed boolean, event_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_ip_max  int := coalesce(public.setting_numeric('signup.max_per_ip_day'), 3)::int;
  v_dev_max int := coalesce(public.setting_numeric('signup.max_per_device_day'), 2)::int;
  v_ip_n    int := 0;
  v_dev_n   int := 0;
  v_ok      boolean;
  v_id      uuid;
begin
  perform pg_advisory_xact_lock(hashtext('vinom.signup'));
  if p_ip is not null then
    select count(*) into v_ip_n from public.signup_events e
     where e.ip = p_ip and e.allowed and e.created_at > now() - interval '24 hours';
  end if;
  if p_device is not null then
    select count(*) into v_dev_n from public.signup_events e
     where e.device_id = p_device and e.allowed and e.created_at > now() - interval '24 hours';
  end if;
  v_ok := v_ip_n < v_ip_max and v_dev_n < v_dev_max;
  insert into public.signup_events (ip, device_id, method, user_id, allowed)
       values (p_ip, p_device, p_method, p_user, v_ok) returning id into v_id;
  if not v_ok then
    perform public.raise_admin_alert('signup_limit', 'warning', 'Too many new accounts from one network or device',
      jsonb_build_object('ip', host(p_ip), 'device', left(p_device, 12), 'method', p_method,
                         'ip_count_24h', v_ip_n, 'device_count_24h', v_dev_n, 'user_id', p_user),
      'signup_limit:' || coalesce(host(p_ip), left(p_device, 12), '?') || ':' || (now() at time zone 'utc')::date);
  end if;
  return query select v_ok, v_id;
end $$;

-- Attach the new account to its email sign-up attempt (the id exists only after Auth created it).
create or replace function public.signup_link_user(p_event uuid, p_user uuid)
returns void language sql security definer set search_path = '' as $$
  update public.signup_events set user_id = p_user where id = p_event and user_id is null;
$$;

-- True when the account was opened over the limit (no welcome gift for it).
create or replace function public.signup_flagged(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.signup_events where user_id = p_user and not allowed);
$$;

revoke all on function public.signup_attempt(inet, text, text, uuid) from public, anon, authenticated;
revoke all on function public.signup_link_user(uuid, uuid) from public, anon, authenticated;
revoke all on function public.signup_flagged(uuid) from public, anon, authenticated;
grant execute on function public.signup_attempt(inet, text, text, uuid) to service_role;
grant execute on function public.signup_link_user(uuid, uuid) to service_role;
grant execute on function public.signup_flagged(uuid) to service_role;
