import { fail, ok } from '@/lib/server/http';
import { getSessionUser } from '@/lib/server/session';
import { getDb } from '@/lib/server/db';
import { publishedGenerations, toExploreItem } from '@/lib/server/explore';
import { profileByUsername } from '@/lib/server/library';

/** GET /api/users/:username/likes?limit= — published work this user liked (public). */
export async function GET(req: Request, { params }: { params: Promise<{ username: string }> }) {
  const found = profileByUsername(decodeURIComponent((await params).username));
  if (!found) return fail(404, 'not_found');
  const viewer = await getSessionUser();
  const db = getDb();
  const limit = Math.min(100, Math.max(1, Number(new URL(req.url).searchParams.get('limit') ?? 60) || 60));
  const items = publishedGenerations()
    .filter((g) => db.likes.has(`${found.user.id}:${g.id}`))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((g) => toExploreItem(g, viewer?.id))
    .filter((x) => x !== null);
  return ok({ items: items.slice(0, limit), total: items.length });
}
