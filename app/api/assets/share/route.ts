import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { createShare } from '@/lib/server/library';

const body = z.object({ ids: z.array(z.string().max(80)).min(1).max(200) });

/** POST /api/assets/share { ids } → { token, count } — mock share link for the caller's own (non-trashed) assets. */
export const POST = withUser(async (user, req) => {
  await latency();
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  const db = getDb();
  const ids = parsed.data.ids.filter((id) => { const a = db.assets.get(id); return !!a && a.userId === user.id && !a.trashedAt; });
  if (!ids.length) return fail(404, 'not_found');
  return ok({ token: createShare(user, ids), count: ids.length });
});
