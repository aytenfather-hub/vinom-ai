-- Model probe (free: reads a Replicate model's schema and official price page, no prediction) — allowlist its path.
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
  if p_path not in ('/api/cron/generations', '/api/cron/admin-alerts', '/api/cron/purge-accounts', '/api/cron/selftest', '/api/cron/model-probe') then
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
