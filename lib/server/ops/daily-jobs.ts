import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { flagOn } from '@/lib/server/admin-users';

/**
 * The site runs its own daily jobs, so they never depend on GitHub Actions (which stopped in Dec 2026 when the
 * account was locked for billing). Every server instance ticks every 30 minutes; claim_job_run() in the database
 * lets exactly one instance run each job, at most once per ~20 hours, and only after 04:00 UTC.
 * Each job has its own switch in feature_flags; the HTTP cron routes (/api/cron/*) keep working too, and
 * every job is safe to run twice (each email and grant is recorded once).
 */
export const DAILY_JOBS = [
  { job: 'billing-reminders', flag: 'ops.daily_billing_reminders' },
  { job: 'purge-accounts', flag: 'ops.daily_purge_accounts' },
] as const;

export const TICK_MS = 30 * 60 * 1000;
export const GAP_MINUTES = 20 * 60;
export const START_HOUR_UTC = 4;

type Job = (typeof DAILY_JOBS)[number]['job'];

async function run(job: Job): Promise<unknown> {
  if (job === 'billing-reminders') return (await import('@/lib/server/billing/reminders')).runBillingReminders();
  const r = await (await import('@/lib/server/auth/purge')).purgeDueAccounts();
  if (r.failed) await (await import('@/lib/server/email/admin-alerts')).emailAdminAlerts().catch(() => undefined);
  return r;
}

/** One pass: runs every due job whose switch is on. Returns what ran (for tests and logs). */
export async function tickDailyJobs(now = new Date()): Promise<Job[]> {
  if (now.getUTCHours() < START_HOUR_UTC) return [];
  const ran: Job[] = [];
  const sb = createServiceClient();
  for (const { job, flag } of DAILY_JOBS) {
    if (!(await flagOn(flag).catch(() => false))) continue;
    const { data: claimed, error } = await sb.rpc('claim_job_run', { p_job: job, p_gap_minutes: GAP_MINUTES });
    if (error || !claimed) continue;
    try {
      const result = await run(job);
      await sb.rpc('finish_job_run', { p_job: job, p_ok: true, p_result: JSON.parse(JSON.stringify(result ?? {})) });
      console.log(`[daily-jobs] ${job} ok`, JSON.stringify(result).slice(0, 300));
    } catch (e) {
      const msg = e instanceof Error ? e.message.slice(0, 200) : 'error';
      await sb.rpc('finish_job_run', { p_job: job, p_ok: false, p_result: { error: msg } });
      console.error(`[daily-jobs] ${job} FAILED:`, msg);
    }
    ran.push(job);
  }
  return ran;
}

let started = false;
/** Called once from instrumentation.ts on server start. The timer never keeps the process alive. */
export function startDailyJobs() {
  if (started) return;
  started = true;
  const tick = () => void tickDailyJobs().catch((e) => console.error('[daily-jobs] tick failed:', e instanceof Error ? e.message.slice(0, 160) : e));
  setTimeout(tick, 2 * 60 * 1000).unref?.();
  setInterval(tick, TICK_MS).unref?.();
}
