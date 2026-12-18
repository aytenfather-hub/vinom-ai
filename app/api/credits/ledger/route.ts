import { ok, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';

/** GET /api/credits/ledger?kind=spend&limit=50 */
export const GET = withUser((user, req) => {
  const url = new URL(req.url);
  const kind = url.searchParams.get('kind');
  const limit = Math.min(500, Number(url.searchParams.get('limit') ?? 200));
  const rows = getDb().ledger
    .filter((l) => l.userId === user.id && (!kind || l.kind === kind))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
  return ok({ items: rows });
});
