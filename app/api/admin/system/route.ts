import { fail, ok, readJson, withAdmin } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import { flagOn } from '@/lib/server/admin-users';
import { meters, type UsageSnapshot } from '@/lib/server/ops/usage-limits';
import { KEEP } from '@/lib/server/ops/backup-file';
import { backupStore } from '@/lib/server/ops/db-backup';
import { keySource } from '@/lib/server/ops/backup-file';

/**
 * GET /api/admin/system — database backups (last 20 runs) and Supabase usage against the Free plan limits.
 * Names of settings only, never values. POST { action: 'backup' } asks the server for a backup now.
 */
export const GET = withAdmin(async () => {
  const store = backupStore();
  const setup = { r2: !!store, separateBucket: !!store?.separate, key: keySource()?.name ?? null, keep: KEEP };
  if (!isRealData()) return ok({ setup, nightly: false, requested: false, backups: [], usage: null });
  const db = createServiceClient();
  const [backups, requested, usage, nightly] = await Promise.all([
    db.from('db_backups').select('id, created_at, finished_at, trigger, ok, object_key, bytes, tables, rows, restore_ok, restore_ms, restore_detail, error').order('created_at', { ascending: false }).limit(20),
    db.from('job_requests').select('requested_at').eq('job', 'db-backup').maybeSingle(),
    db.rpc('ops_usage_snapshot'),
    flagOn('ops.daily_db_backup').catch(() => false),
  ]);
  if (backups.error) return fail(500, 'backups_unavailable', backups.error.message);
  // this month's peaks come from the 30-minute samples
  const since = new Date(); since.setUTCDate(1); since.setUTCHours(0, 0, 0, 0);
  const { data: samples } = await db.from('ops_usage_samples').select('data').gte('taken_at', since.toISOString());
  const snap = usage.data as UsageSnapshot | null;
  if (snap) {
    const peakOf = (k: 'db_connections' | 'realtime_subscriptions') => Math.max(0, ...(samples ?? []).map((s) => Number((s.data as Record<string, unknown>)?.[k] ?? 0)));
    snap.peak = { db_connections: peakOf('db_connections'), realtime_subscriptions: peakOf('realtime_subscriptions'), samples: samples?.length ?? 0 };
  }
  return ok({
    setup, nightly, requested: !!requested.data, backups: backups.data ?? [],
    usage: snap ? { at: snap.at, meters: meters(snap), storageByBucket: snap.storage_by_bucket ?? {}, users: snap.users, samples: snap.peak?.samples ?? 0 } : null,
  });
}, { real: true });

/** POST /api/admin/system { action: 'backup' } — any server instance picks it up within a minute. */
export const POST = withAdmin(async (admin, req) => {
  const body = await readJson<{ action?: string }>(req);
  if (body.action !== 'backup') return fail(400, 'invalid_body', 'Unknown action');
  if (!isRealData()) return ok({ requested: true });
  if (!backupStore()) return fail(409, 'r2_missing', 'R2 is not configured');
  const db = createServiceClient();
  const recent = await db.from('db_backups').select('id').gte('created_at', new Date(Date.now() - 5 * 60 * 1000).toISOString()).limit(1);
  if (recent.data?.length) return fail(429, 'too_soon', 'A backup ran in the last 5 minutes');
  const { error } = await db.from('job_requests').upsert({ job: 'db-backup', requested_at: new Date().toISOString(), requested_by: admin.id }, { onConflict: 'job' });
  if (error) return fail(500, 'request_failed', error.message);
  return ok({ requested: true });
}, { real: true });
