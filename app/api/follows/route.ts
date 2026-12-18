import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { profileByUsername, setFollow } from '@/lib/server/library';

const body = z.object({ username: z.string().min(1).max(60), follow: z.boolean() });

/** POST /api/follows { username, follow } → { following, followers } (signed-in; cannot follow yourself). */
export const POST = withUser(async (user, req) => {
  await latency();
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  const found = profileByUsername(parsed.data.username);
  if (!found) return fail(404, 'not_found');
  if (found.user.id === user.id) return fail(400, 'self_follow', 'You cannot follow yourself');
  return ok(setFollow(user, found.prof, parsed.data.follow));
});
