import { fail, ok } from '@/lib/server/http';
import { NotConfiguredError } from '@/lib/env';
import { cronGuard } from '@/lib/server/cron';
import { emailAdminAlerts } from '@/lib/server/email/admin-alerts';

/**
 * POST with `Authorization: Bearer <CRON_SECRET>` — emails admins every open warning/critical alert
 * that has not been emailed yet (alerts raised inside the database, e.g. the spend cap). Run it every
 * few minutes; each alert is emailed once.
 */
export async function POST(req: Request) {
  const denied = cronGuard(req);
  if (denied) return denied;
  try {
    return ok(await emailAdminAlerts());
  } catch (e) {
    if (e instanceof NotConfiguredError) return fail(503, 'not_configured', `${e.integration} is not set up`);
    console.error('[cron/admin-alerts]', e instanceof Error ? e.message : e);
    return fail(500, 'internal', 'Alert emails failed');
  }
}
