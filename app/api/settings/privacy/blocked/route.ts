import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { invalid } from '@/lib/server/settings';

const list = (userId: string) => {
  const db = getDb();
  return [...db.blocks]
    .filter((b) => b.startsWith(`${userId}:`))
    .map((b) => b.slice(userId.length + 1))
    .map((id) => db.profiles.get(id))
    .filter((p): p is NonNullable<typeof p> => !!p)
    .map((p) => ({ userId: p.userId, username: p.username, displayName: p.displayName, avatarSeed: p.avatarSeed }));
};

/** GET — users I blocked. */
export const GET = withUser(async (user) => {
  await latency();
  return ok({ items: list(user.id) });
});

const body = z.object({ username: z.string().trim().toLowerCase().transform((u) => u.replace(/^@/, '')).pipe(z.string().min(1, 'required').max(40, 'tooLong')) });

/** POST { username } — block a user (hides their work and stops follows/comments; demo). */
export const POST = withUser(async (user, req) => {
  await latency();
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  const db = getDb();
  const target = [...db.profiles.values()].find((p) => p.username.toLowerCase() === parsed.data.username);
  if (!target) return fail(404, 'invalid', 'userNotFound');
  if (target.userId === user.id) return fail(400, 'invalid', 'blockSelf');
  db.blocks.add(`${user.id}:${target.userId}`);
  db.follows.delete(`${user.id}:${target.userId}`);
  db.follows.delete(`${target.userId}:${user.id}`);
  return ok({ items: list(user.id) });
});
