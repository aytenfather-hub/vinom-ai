import { z } from 'zod';
import { fail, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';

/** GET /api/notifications?unread=1&limit=100 — newest first, caller's own only. */
export const GET = withUser((user, req) => {
  const sp = new URL(req.url).searchParams;
  const unread = sp.get('unread') === '1';
  const limit = Math.min(200, Math.max(1, Number(sp.get('limit') ?? 100) || 100));
  const mine = getDb().notifications.filter((n) => n.userId === user.id);
  const items = mine.filter((n) => !unread || !n.read).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  return ok({ items, unreadCount: mine.filter((n) => !n.read).length, total: mine.length });
});

const patchBody = z.object({ ids: z.array(z.string().max(80)).max(500).optional(), all: z.boolean().optional(), read: z.boolean().optional() });

/** PATCH { ids?: string[], all?: boolean, read?: boolean = true } → mark read (or unread with read:false) */
export const PATCH = withUser(async (user, req) => {
  const parsed = patchBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  const { ids, all, read = true } = parsed.data;
  let n = 0;
  for (const x of getDb().notifications) if (x.userId === user.id && (all || ids?.includes(x.id))) { x.read = read; n++; }
  return ok({ ok: true, affected: n });
});

/** DELETE { ids } → remove the caller's notifications */
export const DELETE = withUser(async (user, req) => {
  const parsed = z.object({ ids: z.array(z.string().max(80)).min(1).max(500) }).safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  const db = getDb();
  const before = db.notifications.length;
  db.notifications = db.notifications.filter((x) => !(x.userId === user.id && parsed.data.ids.includes(x.id)));
  return ok({ ok: true, affected: before - db.notifications.length });
});
