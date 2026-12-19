import { fail, ok } from '@/lib/server/http';
import { getSessionUser } from '@/lib/server/session';
import { toExploreItem } from '@/lib/server/explore';
import { getDb } from '@/lib/server/db';
import { isRealData } from '@/lib/env';
import { getExplore } from '@/lib/server/gen/explore-real';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (isRealData()) {
    const r = await getExplore(id);
    return r ? ok(r) : fail(404, 'not_found');
  }
  const db = getDb();
  const g = db.generations.get(id);
  if (!g || !g.published || g.deletedAt) return fail(404, 'not_found');
  const viewer = await getSessionUser();
  const item = toExploreItem(g, viewer?.id);
  if (!item) return fail(404, 'not_found');
  const comments = db.comments.filter((c) => c.generationId === id).map((c) => ({ ...c, author: db.profiles.get(c.userId) }));
  const more = [...db.generations.values()].filter((x) => x.userId === g.userId && x.published && x.id !== id).slice(0, 6).map((x) => toExploreItem(x, viewer?.id)).filter(Boolean);
  return ok({ item, comments, more });
}
