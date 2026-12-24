import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const flags = new Map<string, boolean>();
let claimResult = true;
const claims: { job: string; gap: number }[] = [];
const finished: { job: string; ok: boolean }[] = [];
const alerts: { kind: string; dedupe: string }[] = [];
let runs: { job: string; last_started_at: string | null }[] = [];
vi.mock('@/lib/server/admin-users', () => ({ flagOn: async (k: string) => flags.get(k) ?? false }));
vi.mock('@/lib/supabase/admin', () => ({
  createServiceClient: () => ({
    rpc: async (fn: string, a: Record<string, unknown>) => {
      if (fn === 'claim_job_run') { claims.push({ job: a.p_job as string, gap: a.p_gap_minutes as number }); return { data: claimResult, error: null }; }
      if (fn === 'raise_admin_alert') { alerts.push({ kind: a.p_kind as string, dedupe: a.p_dedupe as string }); return { data: 'a1', error: null }; }
      finished.push({ job: a.p_job as string, ok: !!a.p_ok });
      return { data: null, error: null };
    },
    from: () => ({ select: () => ({ in: async () => ({ data: runs, error: null }) }) }),
  }),
}));
const sweep = vi.fn(async () => 3);
const emailAlerts = vi.fn(async () => ({ alerts: 0, sent: 0 }));
vi.mock('@/lib/server/gen/engine', () => ({ sweepActive: () => sweep() }));
vi.mock('@/lib/server/gen/quota', () => ({ refreshElevenQuota: async () => ({ pct: 10, remaining: 20000 }) }));
vi.mock('@/lib/server/ads/product-ad', () => ({ advanceActiveAds: async () => 0 }));
vi.mock('@/lib/server/email/admin-alerts', () => ({ emailAdminAlerts: () => emailAlerts() }));

import { FREQUENT_JOBS, lateJobs, tickFrequentJobs, watchJobs } from '@/lib/server/ops/site-jobs';

describe('site jobs every 5 minutes (instead of the database calling the site)', () => {
  beforeEach(() => { flags.clear(); claims.length = 0; finished.length = 0; alerts.length = 0; claimResult = true; sweep.mockClear(); emailAlerts.mockClear(); runs = []; });

  it('each job has its own switch; off means it does not run', async () => {
    expect(FREQUENT_JOBS.map((j) => j.flag)).toEqual(['ops.site_generations_sweep', 'ops.site_admin_alerts']);
    expect(await tickFrequentJobs()).toEqual([]);
    flags.set('ops.site_generations_sweep', true);
    expect(await tickFrequentJobs()).toEqual(['generations-sweep']);
    expect(sweep).toHaveBeenCalledOnce();
    expect(claims).toEqual([{ job: 'generations-sweep', gap: 4 }]);
    expect(finished).toEqual([{ job: 'generations-sweep', ok: true }]);
  });

  it('only one server runs a job per period', async () => {
    flags.set('ops.site_admin_alerts', true);
    claimResult = false;
    expect(await tickFrequentJobs()).toEqual([]);
    expect(emailAlerts).not.toHaveBeenCalled();
  });

  it('a failed run is recorded and a critical alert is emailed at once', async () => {
    flags.set('ops.site_generations_sweep', true);
    sweep.mockRejectedValueOnce(new Error('db down'));
    await tickFrequentJobs();
    expect(finished).toEqual([{ job: 'generations-sweep', ok: false }]);
    expect(alerts[0].kind).toBe('job_failed');
    expect(alerts[0].dedupe).toMatch(/^job-failed:generations-sweep:\d{4}-\d\d-\d\dT\d\d$/); // once an hour at most
    expect(emailAlerts).toHaveBeenCalledOnce();
  });

  it('finds late jobs: 15 minutes for the 5-minute jobs, 26 hours for daily ones (from 06:00 UTC)', () => {
    const now = new Date('2026-12-24T10:00:00Z');
    const on = new Set(['generations-sweep', 'admin-alerts', 'purge-accounts', 'db-backup']);
    const rows = [
      { job: 'generations-sweep', last_started_at: '2026-12-24T09:57:00Z' },
      { job: 'admin-alerts', last_started_at: '2026-12-24T09:40:00Z' },
      { job: 'purge-accounts', last_started_at: '2026-12-23T04:20:00Z' },
    ];
    expect(lateJobs(rows, on, now)).toEqual(['admin-alerts', 'purge-accounts', 'db-backup']);
    const early = [{ job: 'admin-alerts', last_started_at: '2026-12-24T04:30:00Z' }];
    expect(lateJobs(early, on, new Date('2026-12-24T05:00:00Z'))).toEqual(['generations-sweep', 'admin-alerts']); // daily: not before 06:00
    expect(lateJobs(rows, new Set(), now)).toEqual([]); // switched off: never late
  });

  it('the watch waits 10 minutes after a start, then alerts each late job', async () => {
    flags.set('ops.site_admin_alerts', true);
    const t0 = Date.parse('2026-12-24T10:00:00Z');
    expect(await watchJobs(t0)).toEqual([]);
    expect(await watchJobs(t0 + 11 * 60_000)).toEqual(['admin-alerts']);
    expect(alerts.map((a) => a.kind)).toEqual(['job_late']);
    expect(await watchJobs(t0 + 12 * 60_000)).toEqual([]); // every 5 minutes, not every tick
  });

  it('adds the switches in an additive migration, on', () => {
    const sql = readFileSync('supabase/migrations/20261224050000_site_jobs.sql', 'utf8');
    expect(sql).toMatch(/'ops\.site_generations_sweep', '[^']*', true, 100\)/);
    expect(sql).toMatch(/'ops\.site_admin_alerts', '[^']*', true, 100\)/);
    expect(sql).toMatch(/on conflict \(key\) do nothing/);
    expect(sql).not.toMatch(/\b(drop|delete|truncate|update)\b/i);
  });

  it('the ops ticker runs them every minute', () => {
    const src = readFileSync('lib/server/ops/daily-jobs.ts', 'utf8');
    expect(src).toMatch(/site\.tickFrequentJobs\(\)/);
    expect(src).toMatch(/site\.watchJobs\(now\)/);
    expect(src).toMatch(/job !== 'db-backup'\) await \(await import\('\.\/site-jobs'\)\)\.alertJob\(job, 'failed'/);
  });
});
