-- =====================================================================================
-- Scheduled jobs, free: Supabase pg_cron + pg_net call the site's /api/cron/* routes.
--   every 5 min   /api/cron/generations     late webhooks, timeouts + automatic refunds
--   every 5 min   /api/cron/admin-alerts    emails new warning/critical admin alerts
--   daily 03:17   /api/cron/purge-accounts  erases accounts 30 days after a deletion request
-- The bearer secret lives only in Supabase Vault (name 'cron_secret') and in the site's
-- CRON_SECRET env var (hPanel). Nothing secret is stored in this file or in app_settings.
-- The target site is app_settings 'cron.base_url' (change it at launch, no deploy needed).
-- No secret or no URL → the job does nothing (no failing calls).
-- =====================================================================================

insert into public.app_settings (key, value, description) values
  ('cron.base_url', '"https://poetic-lemonchiffon-rail-50.hostingersite.com"', 'Site that Supabase pg_cron calls for /api/cron/* (secret: Vault "cron_secret" = CRON_SECRET in hPanel).')
on conflict (key) do nothing;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
  end if;
end $$;

create schema if not exists private;

-- Calls one allow-listed cron route. Returns the pg_net request id (null when skipped).
create or replace function private.call_site_cron(p_path text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base text;
  v_secret text;
  v_id bigint;
begin
  if p_path not in ('/api/cron/generations', '/api/cron/admin-alerts', '/api/cron/purge-accounts') then
    raise exception 'path_not_allowed';
  end if;
  select value #>> '{}' into v_base from public.app_settings where key = 'cron.base_url';
  if v_base is null or v_base !~ '^https://[a-z0-9.-]+$' then
    return null;
  end if;
  begin
    execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v_secret using 'cron_secret';
  exception when undefined_table or invalid_schema_name then
    return null; -- no Vault (local tests)
  end;
  if v_secret is null or length(v_secret) < 16 then
    return null;
  end if;
  execute 'select net.http_post(url := $1, body := ''{}''::jsonb, headers := $2, timeout_milliseconds := 25000)'
    into v_id
    using v_base || p_path, jsonb_build_object('Authorization', 'Bearer ' || v_secret, 'Content-Type', 'application/json');
  return v_id;
end;
$$;

revoke all on function private.call_site_cron(text) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('vinom-generations', '*/5 * * * *', $c$select private.call_site_cron('/api/cron/generations')$c$);
    perform cron.schedule('vinom-admin-alerts', '*/5 * * * *', $c$select private.call_site_cron('/api/cron/admin-alerts')$c$);
    perform cron.schedule('vinom-purge-accounts', '17 3 * * *', $c$select private.call_site_cron('/api/cron/purge-accounts')$c$);
  end if;
end $$;
