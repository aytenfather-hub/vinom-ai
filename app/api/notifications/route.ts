import { ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';

export const GET = withUser((user, req) => {
  const unread = new URL(req.url).searchParams.get('unread') === '1';
  const items = getDb().notifications.filter((n) => n.userId === user.id && (!unread || !n.read)).slice(0, 100);
  return ok({ items });
});

/** PATCH { ids?: string[], all?: boolean } → mark read */
export const PATCH = withUser(async (user, req) => {
  const { ids, all } = await readJson<{ ids?: string[]; all?: boolean }>(req);
  for (const n of getDb().notifications) if (n.userId === user.id && (all || ids?.includes(n.id))) n.read = true;
  return ok({ ok: true });
});
