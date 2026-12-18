import { ok, latency, withAdmin } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { planList } from '@/lib/server/admin';

/** GET /api/admin/plans — plans (config/plans + subscriber counts) and coupons. */
export const GET = withAdmin(async () => {
  await latency();
  const coupons = [...getDb().coupons.values()].sort((a, b) => Number(b.active) - Number(a.active) || a.code.localeCompare(b.code));
  return ok({ plans: planList(), coupons });
});
