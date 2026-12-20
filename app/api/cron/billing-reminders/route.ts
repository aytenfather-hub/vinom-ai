import { fail, ok } from '@/lib/server/http';
import { NotConfiguredError } from '@/lib/env';
import { cronGuard } from '@/lib/server/cron';
import { runBillingReminders } from '@/lib/server/billing/reminders';

/**
 * POST with `Authorization: Bearer <CRON_SECRET>` — yearly renewal reminders (14 days before), trial-ending
 * notices (3 days before), monthly credits for yearly plans, and low/zero balance notices for paying users.
 * Daily is enough; safe to run more often (every send and grant is recorded once).
 */
export async function POST(req: Request) {
  const denied = cronGuard(req);
  if (denied) return denied;
  try {
    return ok(await runBillingReminders());
  } catch (e) {
    if (e instanceof NotConfiguredError) return fail(503, 'not_configured', 'Not set up');
    console.error('[cron/billing-reminders]', e instanceof Error ? e.message : e);
    return fail(500, 'internal', 'Reminders failed');
  }
}
