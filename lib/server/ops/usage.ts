import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { flagOn } from '@/lib/server/admin-users';
import { alertsFor, meters, type UsageSnapshot } from './usage-limits';

/** Takes a usage sample and alerts the admins (panel + email) for any Free plan limit at 70% or more. */
export async function checkUsage(now = new Date()) {
  const db = createServiceClient();
  const { data, error } = await db.rpc('ops_record_usage');
  if (error) throw new Error(`usage: ${error.message}`);
  const ms = meters(data as UsageSnapshot);
  let raised = 0;
  if (await flagOn('ops.usage_alerts').catch(() => true)) {
    for (const a of alertsFor(ms, now)) {
      const m = ms.find((x) => x.id === a.id)!;
      const { data: id } = await db.rpc('raise_admin_alert', {
        p_kind: 'supabase_usage', p_severity: a.severity, p_title: `Supabase ${a.id} at ${a.pct}% of the Free plan limit`,
        p_details: { meter: a.id, pct: a.pct, used: m.peak ?? m.used, limit: m.limit }, p_dedupe: a.dedupe,
      });
      if (id) raised++;
    }
  }
  // the nightly backup is on but no good copy for 36 hours: say so
  if (await flagOn('ops.daily_db_backup').catch(() => false)) {
    const { data: last } = await db.from('db_backups').select('created_at').eq('ok', true).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!last || now.getTime() - new Date(last.created_at).getTime() > 36 * 3600 * 1000) {
      const { data: id } = await db.rpc('raise_admin_alert', {
        p_kind: 'db_backup_stale', p_severity: 'critical', p_title: 'No good database backup in the last 36 hours',
        p_details: { last: last?.created_at ?? null }, p_dedupe: `db-backup-stale:${now.toISOString().slice(0, 10)}`,
      });
      if (id) raised++;
    }
  }
  if (raised) await (await import('@/lib/server/email/admin-alerts')).emailAdminAlerts().catch(() => undefined);
  return { meters: ms, raised };
}
