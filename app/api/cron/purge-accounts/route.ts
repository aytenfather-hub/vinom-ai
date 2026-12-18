import { fail, ok } from '@/lib/server/http';
import { NotConfiguredError } from '@/lib/env';
import { cronGuard } from '@/lib/server/cron';
import { purgeDueAccounts } from '@/lib/server/auth/purge';
import { emailAdminAlerts } from '@/lib/server/email/admin-alerts';

/**
 * POST with `Authorization: Bearer <CRON_SECRET>` — erases accounts whose 30-day deletion grace
 * period is over. Meant for a daily scheduled job; safe to call more often (idempotent).
 */
export async function POST(req: Request) {
  const denied = cronGuard(req);
  if (denied) return denied;
  try {
    const result = await purgeDueAccounts();
    if (result.failed) await emailAdminAlerts().catch(() => undefined);
    return ok(result);
  } catch (e) {
    if (e instanceof NotConfiguredError) return fail(503, 'not_configured', 'Supabase is not set up');
    console.error('[cron/purge-accounts]', e instanceof Error ? e.message : e);
    return fail(500, 'internal', 'Purge failed');
  }
}
