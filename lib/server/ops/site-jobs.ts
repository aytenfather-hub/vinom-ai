import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { flagOn } from '@/lib/server/admin-users';
import { DAILY_JOBS, START_HOUR_UTC } from './daily-jobs';

/**
 * Jobs the site runs itself every few minutes, so they never depend on the database calling the site back
 * (pg_cron → /api/cron/*, which needs the same secret in two places and silently got 401 in Dec 2026).
 * Every server instance ticks every minute; claim_job_run() lets exactly one instance run each job per period.
 * Each job has its own switch in feature_flags. The HTTP cron routes keep working too (additive).
 *
 * A failed run, or a job that did not run on time, raises a critical admin alert and emails it at once.
 */
export const FREQUENT_JOBS = [
  { job: 'generations-sweep', flag: 'ops.site_generations_sweep', everyMinutes: 5 },
  { job: 'admin-alerts', flag: 'ops.site_admin_alerts', everyMinutes: 5 },
] as const;

export type FrequentJob = (typeof FREQUENT_JOBS)[number]['job'];

/** Late = not started for this long while its switch is on (3 missed periods; daily jobs: 26 hours). */
export const LATE_AFTER_MINUTES: Record<string, number> = {
  'generations-sweep': 15,
  'admin-alerts': 15,
  'db-backup': 26 * 60,
  'billing-reminders': 26 * 60,
  'purge-accounts': 26 * 60,
};
export const WATCH_EVERY_MS = 5 * 60 * 1000;

async function runFrequent(job: FrequentJob): Promise<unknown> {
  if (job === 'generations-sweep') {
    const [{ sweepActive }, { refreshElevenQuota }, { advanceActiveAds }] = await Promise.all([
      import('@/lib/server/gen/engine'), import('@/lib/server/gen/quota'), import('@/lib/server/ads/product-ad'),
    ]);
    const [checked, quota] = await Promise.all([sweepActive(50), refreshElevenQuota()]);
    const ads = await advanceActiveAds(20);
    // older videos without a cover image: a few per run, newest first (never fails the sweep)
    const posters = await (await import('@/lib/server/gen/poster')).backfillPosters(5).catch((e) => { console.error('[site-jobs] posters', (e as Error).message?.slice(0, 160)); return -1; });
    const rescan = await (await import('@/lib/server/gen/safety-rescan')).rescanMissed(3).catch((e) => { console.warn('[site-jobs] safety rescan', (e as Error).message); return null; });
    // fal's balance from its billing API (flag providers.balance_guard; at most every 30 min; never fails the sweep)
    const fal = await (await import('@/lib/server/gen/provider-health')).checkFalBalance().catch((e) => `error: ${(e as Error).message?.slice(0, 120)}`);
    return { checked, ads, posters, rescan, fal, elevenlabs: quota ? { pct: quota.pct, remaining: quota.remaining } : null };
  }
  return (await import('@/lib/server/email/admin-alerts')).emailAdminAlerts();
}

/** Raise one critical alert (deduped per job per hour, or per 6 hours when late) and email it now. */
export async function alertJob(job: string, kind: 'failed' | 'late', detail: Record<string, unknown>) {
  try {
    const db = createServiceClient();
    const now = new Date();
    const slot = kind === 'failed' ? now.toISOString().slice(0, 13) : `${now.toISOString().slice(0, 10)}-${Math.floor(now.getUTCHours() / 6)}`;
    await db.rpc('raise_admin_alert', {
      p_kind: kind === 'failed' ? 'job_failed' : 'job_late',
      p_severity: 'critical',
      p_title: kind === 'failed' ? `Scheduled job failed: ${job}` : `Scheduled job did not run on time: ${job}`,
      p_details: { job, ...detail, at: now.toISOString() } as never,
      p_dedupe: `job-${kind}:${job}:${slot}`,
    });
    await (await import('@/lib/server/email/admin-alerts')).emailAdminAlerts();
  } catch (e) {
    console.error(`[site-jobs] alert for ${job} failed:`, e instanceof Error ? e.message.slice(0, 160) : e);
  }
}

const running = new Set<string>();
/** One pass (every minute): runs each due frequent job whose switch is on. Returns what ran. */
export async function tickFrequentJobs(): Promise<FrequentJob[]> {
  const ran: FrequentJob[] = [];
  const sb = createServiceClient();
  for (const { job, flag, everyMinutes } of FREQUENT_JOBS) {
    if (running.has(job)) continue;
    if (!(await flagOn(flag).catch(() => false))) continue;
    // a minute less than the period, so a 1-minute tick keeps the 5-minute rhythm
    const { data: claimed, error } = await sb.rpc('claim_job_run', { p_job: job, p_gap_minutes: everyMinutes - 1 });
    if (error || !claimed) continue;
    running.add(job);
    ran.push(job);
    try {
      const result = await runFrequent(job);
      await sb.rpc('finish_job_run', { p_job: job, p_ok: true, p_result: JSON.parse(JSON.stringify(result ?? {})) });
    } catch (e) {
      const msg = e instanceof Error ? e.message.slice(0, 200) : 'error';
      await sb.rpc('finish_job_run', { p_job: job, p_ok: false, p_result: { error: msg } });
      console.error(`[site-jobs] ${job} FAILED:`, msg);
      if (job !== 'admin-alerts') await alertJob(job, 'failed', { error: msg });
      else console.error('[site-jobs] admin alert emails are failing; the alert stays open on the admin page');
    } finally {
      running.delete(job);
    }
  }
  return ran;
}

type RunRow = { job: string; last_started_at: string | null };
/**
 * Which switched-on jobs are late: not started within LATE_AFTER_MINUTES. A daily job only counts as late
 * two hours into its window (from 06:00 UTC), so a fresh day never alerts before the job had its chance.
 */
export function lateJobs(rows: RunRow[], on: Set<string>, now = new Date()): string[] {
  const byJob = new Map(rows.map((r) => [r.job, r.last_started_at]));
  const daily = new Set<string>(DAILY_JOBS.map((d) => d.job));
  const late: string[] = [];
  for (const job of on) {
    const limit = LATE_AFTER_MINUTES[job];
    if (!limit) continue;
    if (daily.has(job) && now.getUTCHours() < START_HOUR_UTC + 2) continue;
    const started = byJob.get(job);
    if (!started || now.getTime() - new Date(started).getTime() > limit * 60_000) late.push(job);
  }
  return late;
}

let lastWatch = 0;
let bootAt = 0;
/** Every 5 minutes: alert on any switched-on job that is late. Skips the first 10 minutes after a start. */
export async function watchJobs(now = Date.now()): Promise<string[]> {
  if (!bootAt) bootAt = now;
  if (now - bootAt < 10 * 60_000 || now - lastWatch < WATCH_EVERY_MS) return [];
  lastWatch = now;
  const sb = createServiceClient();
  const all = [...FREQUENT_JOBS.map((j) => [j.job, j.flag] as const), ...DAILY_JOBS.map((j) => [j.job, j.flag] as const)];
  const on = new Set<string>();
  for (const [job, flag] of all) if (await flagOn(flag).catch(() => false)) on.add(job);
  if (!on.size) return [];
  const { data, error } = await sb.from('job_runs').select('job, last_started_at').in('job', [...on]);
  if (error) return [];
  const late = lateJobs((data ?? []) as RunRow[], on, new Date(now));
  for (const job of late) {
    const started = (data ?? []).find((r) => r.job === job)?.last_started_at ?? null;
    await alertJob(job, 'late', { lastStarted: started, expectedEveryMinutes: LATE_AFTER_MINUTES[job] });
  }
  return late;
}
