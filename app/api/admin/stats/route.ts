import { ok, latency, withAdmin } from '@/lib/server/http';
import { dashboardStats } from '@/lib/server/admin';

/** GET /api/admin/stats?days=7|30|90 — dashboard KPIs + chart series. */
export const GET = withAdmin(async (_admin, req) => {
  await latency();
  const d = Number(new URL(req.url).searchParams.get('days'));
  const days = [7, 30, 90].includes(d) ? d : 30;
  return ok(dashboardStats(days));
});
