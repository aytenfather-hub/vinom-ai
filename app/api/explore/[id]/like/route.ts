import { fail, ok, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';

/** POST toggles like for the signed-in user. */
export const POST = withUser<{ params: Promise<{ id: string }> }>(async (user, _req, { params }) => {
  const { id } = await params;
  const db = getDb();
  const g = db.generations.get(id);
  if (!g || !g.published) return fail(404, 'not_found');
  const key = `${user.id}:${id}`;
  const liked = !db.likes.has(key);
  if (liked) db.likes.add(key); else db.likes.delete(key);
  return ok({ liked });
});
