-- =====================================================================================
-- VINOM AI — 0003 platform operations: settings, provider spend cap, AI usage, webhooks,
-- rate limits, admin alerts. All of these are server-only (service role) except admin reads.
-- =====================================================================================

-- ------------------------------------------------------------------ app settings (admin-editable)
create table public.app_settings (
  key         text primary key,
  value       jsonb not null,
  description text,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id) on delete set null
);
create trigger app_settings_touch before update on public.app_settings for each row execute function public.touch_updated_at();
alter table public.app_settings enable row level security;
create policy app_settings_admin_read on public.app_settings for select using (public.is_admin());
-- writes go through the admin API (service role) so each change is audited

insert into public.app_settings (key, value, description) values
  ('spend.daily_cap_usd', '5', 'Hard cap on real provider cost (fal + Claude) per UTC day. Generation stops when reached.'),
  ('spend.alert_pct', '80', 'Alert admins when today''s provider cost reaches this % of the cap.'),
  ('claude.user_daily_cap_usd', '0.10', 'Max Claude cost one user can trigger per UTC day (Enhance, Director, ...).'),
  ('generation.paused', 'false', 'Emergency stop for all new generations.')
on conflict (key) do nothing;

create or replace function public.setting_numeric(p_key text) returns numeric
language sql stable security definer set search_path = '' as $$
  select (value #>> '{}')::numeric from public.app_settings where key = p_key;
$$;

-- ------------------------------------------------------------------ admin alerts
create table public.admin_alerts (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null,        -- spend_cap_near | spend_cap_reached | model_failure_rate | content_report | webhook_failed | agent_cap
  severity    text not null default 'warning' check (severity in ('info', 'warning', 'critical')),
  title       text not null,
  details     jsonb not null default '{}',
  dedupe_key  text unique,          -- one open alert per key (e.g. 'spend_cap_reached:2026-12-18')
  emailed_at  timestamptz,
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id) on delete set null
);
create index admin_alerts_open_idx on public.admin_alerts (created_at desc) where resolved_at is null;
alter table public.admin_alerts enable row level security;
create policy admin_alerts_read on public.admin_alerts for select using (public.is_admin());

create or replace function public.raise_admin_alert(p_kind text, p_severity text, p_title text, p_details jsonb, p_dedupe text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.admin_alerts (kind, severity, title, details, dedupe_key)
       values (p_kind, p_severity, p_title, coalesce(p_details, '{}'), p_dedupe)
  on conflict (dedupe_key) do nothing
  returning id into v_id;
  return v_id;                      -- null when an alert with this key already exists
end $$;

-- ------------------------------------------------------------------ provider spend (daily cap)
-- Real USD cost per UTC day and provider. Reserved before a job/Claude call, adjusted to the real cost after.
create table public.spend_daily (
  day        date not null,
  provider   text not null,          -- 'fal' | 'anthropic' | ...
  usd        numeric(12,6) not null default 0,
  calls      int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (day, provider)
);
alter table public.spend_daily enable row level security;
create policy spend_daily_admin_read on public.spend_daily for select using (public.is_admin());

-- Atomically reserve p_usd of today's budget. Returns false (and raises an alert) when it would pass the cap.
-- Serialised with a per-day advisory lock, so concurrent jobs can never overshoot the cap together.
create or replace function public.reserve_spend(p_provider text, p_usd numeric)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_day   date := (now() at time zone 'utc')::date;
  v_cap   numeric := public.setting_numeric('spend.daily_cap_usd');
  v_pct   numeric := coalesce(public.setting_numeric('spend.alert_pct'), 80);
  v_total numeric;
begin
  if p_usd is null or p_usd < 0 then raise exception 'invalid_amount'; end if;
  perform pg_advisory_xact_lock(hashtext('vinom.spend'), (v_day - date '2000-01-01'));
  select coalesce(sum(usd), 0) into v_total from public.spend_daily where day = v_day;
  if v_cap is not null and v_total + p_usd > v_cap then
    perform public.raise_admin_alert('spend_cap_reached', 'critical', 'Daily provider spend cap reached',
      jsonb_build_object('day', v_day, 'cap_usd', v_cap, 'spent_usd', v_total, 'blocked_usd', p_usd, 'provider', p_provider),
      'spend_cap_reached:' || v_day);
    return false;
  end if;
  insert into public.spend_daily (day, provider, usd, calls) values (v_day, p_provider, p_usd, 1)
  on conflict (day, provider) do update set usd = public.spend_daily.usd + excluded.usd,
                                            calls = public.spend_daily.calls + 1, updated_at = now();
  v_total := v_total + p_usd;
  if v_cap is not null and v_cap > 0 and v_total >= v_cap * v_pct / 100 then
    perform public.raise_admin_alert('spend_cap_near', 'warning', 'Daily provider spend is close to the cap',
      jsonb_build_object('day', v_day, 'cap_usd', v_cap, 'spent_usd', v_total, 'pct', v_pct),
      'spend_cap_near:' || v_day);
  end if;
  return true;
end $$;

-- Correct a reservation to the real cost (delta may be negative, e.g. provider did not bill a failed job).
create or replace function public.adjust_spend(p_provider text, p_delta numeric, p_day date default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_day date := coalesce(p_day, (now() at time zone 'utc')::date);
begin
  insert into public.spend_daily (day, provider, usd) values (v_day, p_provider, greatest(0, p_delta))
  on conflict (day, provider) do update set usd = greatest(0, public.spend_daily.usd + p_delta), updated_at = now();
end $$;

-- ------------------------------------------------------------------ Claude / AI usage (every call is logged)
create table public.ai_usage (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid references auth.users(id) on delete set null,
  feature            text not null,     -- enhance | director | mstudio | moderation | agent:writer | ...
  model              text not null,
  input_tokens       int not null default 0,
  output_tokens      int not null default 0,
  cache_read_tokens  int not null default 0,
  cache_write_tokens int not null default 0,
  usd                numeric(12,6) not null default 0,
  batch              boolean not null default false,
  ok                 boolean not null default true,
  ref                text,              -- generation / project id
  created_at         timestamptz not null default now()
);
create index ai_usage_created_idx on public.ai_usage (created_at desc);
create index ai_usage_user_idx on public.ai_usage (user_id, created_at desc);
create index ai_usage_feature_idx on public.ai_usage (feature, created_at desc);
alter table public.ai_usage enable row level security;
create policy ai_usage_admin_read on public.ai_usage for select using (public.is_admin());

create or replace function public.ai_user_spend_today(p_user uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(usd), 0) from public.ai_usage
   where user_id = p_user and created_at >= ((now() at time zone 'utc')::date at time zone 'utc');
$$;

-- ------------------------------------------------------------------ webhook events (idempotency + failure log)
create table public.webhook_events (
  provider     text not null,          -- 'stripe' | 'fal' | 'resend'
  event_id     text not null,
  type         text not null,
  status       text not null default 'processing' check (status in ('processing', 'processed', 'failed', 'ignored')),
  attempts     int not null default 1,
  error        text,
  payload      jsonb,
  received_at  timestamptz not null default now(),
  processed_at timestamptz,
  primary key (provider, event_id)
);
create index webhook_events_failed_idx on public.webhook_events (received_at desc) where status = 'failed';
alter table public.webhook_events enable row level security;
create policy webhook_events_admin_read on public.webhook_events for select using (public.is_admin());

-- Claim an event before handling it. Returns 'new' or 'retry' (handle it) or 'duplicate' (skip it).
-- A 'processing' claim older than 5 minutes is treated as crashed and may be retried.
create or replace function public.webhook_claim(p_provider text, p_event_id text, p_type text, p_payload jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare v_status text; v_received timestamptz;
begin
  insert into public.webhook_events (provider, event_id, type, payload) values (p_provider, p_event_id, p_type, p_payload)
  on conflict (provider, event_id) do nothing;
  if found then return 'new'; end if;
  select status, received_at into v_status, v_received from public.webhook_events
   where provider = p_provider and event_id = p_event_id for update;
  if v_status = 'failed' or (v_status = 'processing' and v_received < now() - interval '5 minutes') then
    update public.webhook_events set status = 'processing', attempts = attempts + 1, received_at = now(), error = null
     where provider = p_provider and event_id = p_event_id;
    return 'retry';
  end if;
  return 'duplicate';
end $$;

create or replace function public.webhook_finish(p_provider text, p_event_id text, p_status text, p_error text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.webhook_events set status = p_status, error = left(p_error, 2000), processed_at = now()
   where provider = p_provider and event_id = p_event_id;
  if p_status = 'failed' then
    perform public.raise_admin_alert('webhook_failed', 'warning', 'Webhook processing failed',
      jsonb_build_object('provider', p_provider, 'event_id', p_event_id, 'error', left(p_error, 500)),
      'webhook_failed:' || p_provider || ':' || p_event_id);
  end if;
end $$;

-- ------------------------------------------------------------------ rate limits (fixed window, atomic)
create unlogged table public.rate_limits (
  key          text not null,          -- e.g. 'login:ip:1.2.3.4', 'gen:user:<uuid>', 'checkout:user:<uuid>'
  window_start timestamptz not null,
  hits         int not null default 0,
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;   -- no policies: service role only

-- Count one hit; returns true while the caller is within p_limit hits per p_window_sec seconds.
create or replace function public.rate_limit_hit(p_key text, p_limit int, p_window_sec int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_sec) * p_window_sec);
  v_hits int;
begin
  insert into public.rate_limits (key, window_start, hits) values (p_key, v_window, 1)
  on conflict (key, window_start) do update set hits = public.rate_limits.hits + 1
  returning hits into v_hits;
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;
  return v_hits <= p_limit;
end $$;

-- ------------------------------------------------------------------ lock everything down to the service role
revoke all on function public.setting_numeric(text) from public, anon, authenticated;
revoke all on function public.raise_admin_alert(text, text, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.reserve_spend(text, numeric) from public, anon, authenticated;
revoke all on function public.adjust_spend(text, numeric, date) from public, anon, authenticated;
revoke all on function public.ai_user_spend_today(uuid) from public, anon, authenticated;
revoke all on function public.webhook_claim(text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.webhook_finish(text, text, text, text) from public, anon, authenticated;
revoke all on function public.rate_limit_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.setting_numeric(text) to service_role;
grant execute on function public.raise_admin_alert(text, text, text, jsonb, text) to service_role;
grant execute on function public.reserve_spend(text, numeric) to service_role;
grant execute on function public.adjust_spend(text, numeric, date) to service_role;
grant execute on function public.ai_user_spend_today(uuid) to service_role;
grant execute on function public.webhook_claim(text, text, text, jsonb) to service_role;
grant execute on function public.webhook_finish(text, text, text, text) to service_role;
grant execute on function public.rate_limit_hit(text, int, int) to service_role;
revoke all on public.app_settings, public.admin_alerts, public.spend_daily, public.ai_usage, public.webhook_events, public.rate_limits
  from anon;
revoke insert, update, delete on public.app_settings, public.admin_alerts, public.spend_daily, public.ai_usage, public.webhook_events, public.rate_limits
  from authenticated;
