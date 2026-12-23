import { ok, withAdmin } from '@/lib/server/http';
import { welcomeStats } from '@/lib/server/welcome';

/** GET /api/admin/welcome?days=30 — how people answered the welcome questions (counts only, no names). */
export const GET = withAdmin(async (_admin, req) => {
  const n = Number(new URL(req.url).searchParams.get('days'));
  const days = [7, 30, 90, 365].includes(n) ? n : 30;
  return ok(await welcomeStats(days));
}, { real: true });
