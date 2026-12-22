import { ok, withAdmin } from '@/lib/server/http';
import { paymentsReadiness } from '@/lib/server/billing/readiness';

/** GET /api/admin/readiness — what payments still need (setting names only, never values). */
export const GET = withAdmin(async () => ok(await paymentsReadiness()), { real: true });
