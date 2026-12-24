import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const flags = new Map<string, boolean>();
const claims: string[] = [];
let claimResult = true;
const finished: { job: string; ok: boolean }[] = [];
vi.mock('@/lib/server/admin-users', () => ({ flagOn: async (k: string) => flags.get(k) ?? false }));
vi.mock('@/lib/supabase/admin', () => ({
  createServiceClient: () => ({
    rpc: async (fn: string, a: { p_job: string; p_ok?: boolean }) => {
      if (fn === 'claim_job_run') { claims.push(a.p_job); return { data: claimResult, error: null }; }
      finished.push({ job: a.p_job, ok: !!a.p_ok });
      return { data: null, error: null };
    },
  }),
}));
const reminders = vi.fn(async () => ({ sent: 1 }));
const purge = vi.fn(async () => ({ purged: 0, failed: 0 }));
vi.mock('@/lib/server/billing/reminders', () => ({ runBillingReminders: () => reminders() }));
vi.mock('@/lib/server/auth/purge', () => ({ purgeDueAccounts: () => purge() }));
vi.mock('@/lib/server/email/admin-alerts', () => ({ emailAdminAlerts: async () => undefined }));
const backup = vi.fn(async (_t: string) => ({ id: 'b1', ok: true, key: 'backups/db/x', bytes: 10, rows: 5, restore: { ms: 9 }, pruned: 0 } as { id: string; ok: boolean; error?: string; key?: string; bytes?: number; rows?: number; restore?: { ms: number }; pruned?: number }));
vi.mock('@/lib/server/ops/db-backup', () => ({ runDbBackup: (t: string) => backup(t), backupRunning: () => false, takeBackupRequest: async () => false }));
vi.mock('@/lib/server/ops/sfx-selftest', () => ({ takeAndRunSfxSelftest: async () => false }));
vi.mock('@/lib/server/ops/dub-lab', () => ({ takeAndRunDubLab: async () => false }));
vi.mock('@/lib/server/ops/site-jobs', () => ({ alertJob: async () => undefined, tickFrequentJobs: async () => [], watchJobs: async () => [] }));

import { tickDailyJobs, GAP_MINUTES, DAILY_JOBS } from '@/lib/server/ops/daily-jobs';

const at = (h: number) => new Date(Date.UTC(2026, 11, 24, h, 10));

describe('in-app daily jobs', () => {
  beforeEach(() => { flags.clear(); claims.length = 0; finished.length = 0; claimResult = true; reminders.mockClear(); purge.mockClear(); });

  it('runs only switched-on jobs, after 04:00 UTC, and records the result', async () => {
    flags.set('ops.daily_billing_reminders', true);
    expect(await tickDailyJobs(at(3))).toEqual([]);
    expect(await tickDailyJobs(at(5))).toEqual(['billing-reminders']);
    expect(reminders).toHaveBeenCalledOnce();
    expect(purge).not.toHaveBeenCalled(); // account erasure stays off until the owner turns it on
    expect(finished).toEqual([{ job: 'billing-reminders', ok: true }]);
  });

  it('backs up the database first (before any erasure), and records a failed backup as failed', async () => {
    expect(DAILY_JOBS[0]).toEqual({ job: 'db-backup', flag: 'ops.daily_db_backup' });
    flags.set('ops.daily_db_backup', true);
    flags.set('ops.daily_purge_accounts', true);
    expect(await tickDailyJobs(at(4))).toEqual(['db-backup', 'purge-accounts']);
    expect(backup).toHaveBeenCalledWith('nightly');
    expect(finished[0]).toEqual({ job: 'db-backup', ok: true });
    finished.length = 0;
    backup.mockResolvedValueOnce({ id: 'b2', ok: false, error: 'restore test failed' });
    flags.delete('ops.daily_purge_accounts');
    await tickDailyJobs(at(5));
    expect(finished).toEqual([{ job: 'db-backup', ok: false }]);
  });

  it('does nothing when another instance already claimed the job', async () => {
    flags.set('ops.daily_billing_reminders', true);
    claimResult = false;
    expect(await tickDailyJobs(at(6))).toEqual([]);
    expect(claims).toEqual(['billing-reminders']);
    expect(reminders).not.toHaveBeenCalled();
  });

  it('records a failure instead of throwing', async () => {
    flags.set('ops.daily_billing_reminders', true);
    reminders.mockRejectedValueOnce(new Error('boom'));
    expect(await tickDailyJobs(at(7))).toEqual(['billing-reminders']);
    expect(finished).toEqual([{ job: 'billing-reminders', ok: false }]);
  });

  it('runs at most about once a day, and the migration is additive with erasure off by default', () => {
    expect(GAP_MINUTES).toBeGreaterThanOrEqual(18 * 60);
    const sql = readFileSync('supabase/migrations/20261224020000_job_runs.sql', 'utf8');
    expect(sql).not.toMatch(/\bdrop\s+(table|column|function)\b|\bdelete\s+from\b|\btruncate\b/i);
    expect(sql).toMatch(/enable row level security/);
    expect(sql).toMatch(/'ops\.daily_purge_accounts'[^)]*false/);
    expect(readFileSync('instrumentation.ts', 'utf8')).toMatch(/startDailyJobs/);
  });
});
