-- The site now runs these itself (ops.site_generations_sweep, ops.site_admin_alerts; lib/server/ops/site-jobs.ts),
-- verified on live 2026-12-24 02:13 and 02:17 UTC. Paused, not deleted, so they never run twice:
-- select cron.alter_job(jobid, active := true) from cron.job where jobname = '...'; turns one back on.
select cron.alter_job(jobid, active := false) from cron.job where jobname in ('vinom-generations', 'vinom-admin-alerts');
