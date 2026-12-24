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
  { job: 'db-backup', flag: 'ops.daily_db_backup' }, // first: a fresh copy before anything is erased
  { job: 'billing-reminders', flag: 'ops.daily_billing_reminders' },
  { job: 'purge-accounts', flag: 'ops.daily_purge_accounts' },
] as const;

export const TICK_MS = 30 * 60 * 1000;
export const GAP_MINUTES = 20 * 60;
export const START_HOUR_UTC = 4;

type Job = (typeof DAILY_JOBS)[number]['job'];

async function run(job: Job): Promise<unknown> {
  if (job === 'db-backup') {
    const r = await (await import('./db-backup')).runDbBackup('nightly');
    if (!r.ok) throw new Error(r.error ?? 'backup failed'); // alert + email already sent by runDbBackup
    return { key: r.key, bytes: r.bytes, rows: r.rows, restoreMs: r.restore?.ms, pruned: r.pruned };
  }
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
      // the backup raises and emails its own alert; every other daily job is alerted here
      if (job !== 'db-backup') await (await import('./site-jobs')).alertJob(job, 'failed', { error: msg });
    }
    ran.push(job);
  }
  return ran;
}

export const OPS_TICK_MS = 60 * 1000;
export const USAGE_EVERY_MS = 30 * 60 * 1000;
let lastUsage = 0;
/**
 * Every minute: a "back up now" asked from the admin page (job_requests), and every 30 minutes a Supabase usage
 * sample with alerts at 70% of the Free plan limits. Both are light single queries when there is nothing to do.
 */
export async function tickOps(now = Date.now()) {
  const done: string[] = [];
  // generations sweep + admin alert emails (every 5 minutes), then the late-job watch (every 5 minutes)
  const site = await import('./site-jobs');
  done.push(...(await site.tickFrequentJobs().catch((e) => { console.error('[ops] frequent jobs failed:', e instanceof Error ? e.message.slice(0, 160) : e); return []; })));
  const late = await site.watchJobs(now).catch(() => [] as string[]);
  if (late.length) console.error('[ops] late jobs:', late.join(', '));
  const backup = await import('./db-backup');
  if (!backup.backupRunning() && (await backup.takeBackupRequest())) {
    done.push('db-backup');
    void backup.runDbBackup('manual');
  }
  // a queued sound-effects self-test (service role only; see sfx-selftest.ts), in the background
  // a queued dubbing diagnostic (service role only; see dub-lab.ts), in the background
  void import('./dub-lab').then((m) => m.takeAndRunDubLab()).then((ran) => ran && console.log('[ops] dub-lab ran'), (e) => console.error('[ops] dub-lab failed:', e instanceof Error ? e.message.slice(0, 160) : e));
  void import('./sfx-selftest').then((m) => m.takeAndRunSfxSelftest()).then((ran) => ran && console.log('[ops] sfx-selftest ran'), (e) => console.error('[ops] sfx-selftest failed:', e instanceof Error ? e.message.slice(0, 160) : e));
  if (now - lastUsage >= USAGE_EVERY_MS) {
    lastUsage = now;
    await (await import('./usage')).checkUsage(new Date(now)).then(() => done.push('usage'), (e) => console.error('[ops] usage check failed:', e instanceof Error ? e.message.slice(0, 160) : e));
  }
  return done;
}

let started = false;
/** Called once from instrumentation.ts on server start. The timers never keep the process alive. */
export function startDailyJobs() {
  if (started) return;
  started = true;
  const tick = () => void tickDailyJobs().catch((e) => console.error('[daily-jobs] tick failed:', e instanceof Error ? e.message.slice(0, 160) : e));
  setTimeout(tick, 2 * 60 * 1000).unref?.();
  setInterval(tick, TICK_MS).unref?.();
  const ops = () => void tickOps().catch((e) => console.error('[ops] tick failed:', e instanceof Error ? e.message.slice(0, 160) : e));
  setTimeout(ops, 60 * 1000).unref?.();
  setInterval(ops, OPS_TICK_MS).unref?.();
}
