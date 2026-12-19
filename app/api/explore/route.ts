import { ok } from '@/lib/server/http';
import { getSessionUser } from '@/lib/server/session';
import { publishedGenerations, toExploreItem } from '@/lib/server/explore';
import { getDb } from '@/lib/server/db';
import { isRealData } from '@/lib/env';
import { listExplore } from '@/lib/server/gen/explore-real';

/** Public feed. GET /api/explore?kind=&model=&sort=latest|top&q=&author=username&following=1&limit=&offset= */
export async function GET(req: Request) {
  if (isRealData()) return ok(await listExplore(new URL(req.url).searchParams));
  const viewer = await getSessionUser();
  const sp = new URL(req.url).searchParams;
  const db = getDb();
  let gens = publishedGenerations();
  const author = sp.get('author');
  if (author) {
    const prof = [...db.profiles.values()].find((p) => p.username === author);
    gens = gens.filter((g) => g.userId === prof?.userId);
  }
  if (sp.get('following') === '1' && viewer) gens = gens.filter((g) => db.follows.has(`${viewer.id}:${g.userId}`));
  let items = gens.map((g) => toExploreItem(g, viewer?.id)).filter((x) => x !== null);
  const kind = sp.get('kind'); if (kind) items = items.filter((i) => i.kind === kind);
  const model = sp.get('model'); if (model) items = items.filter((i) => i.model === model);
  const q = sp.get('q')?.toLowerCase(); if (q) items = items.filter((i) => i.prompt.toLowerCase().includes(q));
  items.sort((a, b) => (sp.get('sort') === 'top' ? b.likes - a.likes : b.createdAt.localeCompare(a.createdAt)));
  const limit = Math.min(100, Number(sp.get('limit') ?? 40));
  const offset = Number(sp.get('offset') ?? 0);
  return ok({ items: items.slice(offset, offset + limit), total: items.length });
}
