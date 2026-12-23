-- In-app daily jobs (additive). GitHub Actions can stop (billing lock, Dec 2026), so the site itself runs its
-- daily jobs: every server instance ticks, and claim_job_run() lets exactly one of them run each job per gap.
create table if not exists public.job_runs (
  job text primary key,
  last_started_at timestamptz,
  last_finished_at timestamptz,
  last_ok boolean,
  last_result jsonb,
  runs integer not null default 0
);
alter table public.job_runs enable row level security;
drop policy if exists job_runs_admin_read on public.job_runs;
create policy job_runs_admin_read on public.job_runs for select to authenticated using ((select private.is_admin()));

-- true for exactly one caller when the job has not started within p_gap_minutes (atomic: row lock / unique key)
create or replace function public.claim_job_run(p_job text, p_gap_minutes integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_rows integer;
begin
  insert into public.job_runs (job) values (p_job) on conflict (job) do nothing;
  update public.job_runs set last_started_at = now(), runs = runs + 1
   where job = p_job and (last_started_at is null or last_started_at < now() - make_interval(mins => p_gap_minutes));
  get diagnostics v_rows = row_count;
  return v_rows = 1;
end $$;

create or replace function public.finish_job_run(p_job text, p_ok boolean, p_result jsonb)
returns void language sql security definer set search_path = public as $$
  update public.job_runs set last_finished_at = now(), last_ok = p_ok, last_result = p_result where job = p_job;
$$;

revoke all on function public.claim_job_run(text, integer) from public, anon, authenticated;
revoke all on function public.finish_job_run(text, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.claim_job_run(text, integer) to service_role;
grant execute on function public.finish_job_run(text, boolean, jsonb) to service_role;

insert into public.feature_flags (key, description, enabled, rollout_pct) values
  ('ops.daily_billing_reminders', 'The site runs the daily billing/trial reminder emails itself (about 04:30 UTC)', true, 100),
  ('ops.daily_purge_accounts', 'The site erases accounts whose 30-day deletion period is over, daily. OFF until the owner approves', false, 100)
on conflict (key) do nothing;
