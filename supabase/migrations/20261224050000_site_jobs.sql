-- The site runs the 5-minute jobs itself (lib/server/ops/site-jobs.ts): the generations sweep and the admin
-- alert emails. The database's pg_cron → /api/cron/* calls are refused with 401 when CRON_SECRET in Hostinger
-- and the Vault secret differ, so these no longer depend on them. Additive: switches only.
insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('ops.site_generations_sweep', 'The site checks late generations, refunds expired ones, reads the ElevenLabs balance and advances product ads every 5 minutes', true, 100),
  ('ops.site_admin_alerts', 'The site emails new admin alerts every 5 minutes, and alerts at once when a scheduled job fails or is late', true, 100)
on conflict (key) do nothing;
