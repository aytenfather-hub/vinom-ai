import { ok, withAdmin } from '@/lib/server/http';
import { signupSourceReport } from '@/lib/server/auth/signup-source';

/** GET /api/admin/sources?days=30 — sign-ups per source, campaign and day. */
export const GET = withAdmin(async (_admin, req) => {
  const n = Number(new URL(req.url).searchParams.get('days'));
  const days = [7, 30, 90, 365].includes(n) ? n : 30;
  return ok(await signupSourceReport(days));
}, { real: true });
