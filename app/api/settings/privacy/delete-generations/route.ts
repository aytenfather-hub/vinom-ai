import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, nowIso } from '@/lib/server/db';
import { invalid } from '@/lib/server/settings';

const body = z.object({ confirm: z.literal('DELETE', 'confirmMismatch') });

/** POST { confirm: "DELETE" } — soft-deletes all of the user's finished generations (assets go to Trash). Running jobs are kept. */
export const POST = withUser(async (user, req) => {
  await latency(500, 900);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  const db = getDb();
  const now = nowIso();
  const ids = new Set<string>();
  for (const g of db.generations.values()) {
    if (g.userId !== user.id || g.deletedAt || g.status === 'queued' || g.status === 'running') continue;
    g.deletedAt = now;
    g.published = false;
    ids.add(g.id);
  }
  for (const a of db.assets.values()) if (a.userId === user.id && a.generationId && ids.has(a.generationId)) a.trashedAt = now;
  if (!ids.size) return fail(400, 'invalid', 'nothingToDelete');
  return ok({ deleted: ids.size });
});
