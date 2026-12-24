-- The site now erases due accounts itself (ops.daily_purge_accounts; lib/server/ops/daily-jobs.ts), verified on live
-- 2026-12-24 04:11 UTC: purged 2, failed 0, every other account untouched. Paused, not deleted, so it never runs twice:
-- select cron.alter_job(jobid, active := true) from cron.job where jobname = 'vinom-purge-accounts'; turns it back on.
select cron.alter_job(jobid, active := false) from cron.job where jobname = 'vinom-purge-accounts';
