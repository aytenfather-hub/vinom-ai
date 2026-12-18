import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { extrasFor, invalid } from '@/lib/server/settings';

const body = z.object({ provider: z.enum(['google', 'apple']), connected: z.boolean() });

/** POST { provider, connected } — mock OAuth link/unlink. Refuses to remove the last way to sign in. */
export const POST = withUser(async (user, req) => {
  await latency(400, 900);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  const row = getDb().users.get(user.id);
  if (!row) return fail(404, 'not_found');
  const { provider, connected } = parsed.data;
  const set = new Set(row.identities);
  if (connected) set.add(provider);
  else {
    if (set.size <= 1 && !extrasFor(user.id).passwordHash) return fail(400, 'last_login_method', 'lastLoginMethod');
    set.delete(provider);
  }
  row.identities = [...set];
  return ok({ identities: row.identities });
});
