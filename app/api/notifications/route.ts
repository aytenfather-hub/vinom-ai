import { z } from 'zod';
import { fail, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { isRealData } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import type { Notification } from '@/lib/types';

const UUID = /^[0-9a-f-]{36}$/i;
type Row = { id: string; user_id: string; kind: string; title: string; body: string; href: string | null; read: boolean; created_at: string };
const toN = (r: Row): Notification => ({ id: r.id, userId: r.user_id, kind: r.kind as Notification['kind'], title: r.title, body: r.body, href: r.href ?? undefined, read: r.read, createdAt: r.created_at });

/** GET /api/notifications?unread=1&limit=100 — newest first, caller's own only. */
export const GET = withUser(async (user, req) => {
  const sp = new URL(req.url).searchParams;
  const unread = sp.get('unread') === '1';
  const limit = Math.min(200, Math.max(1, Number(sp.get('limit') ?? 100) || 100));
  if (isRealData()) {
    const sb = createServiceClient();
    let q = sb.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(limit);
    if (unread) q = q.eq('read', false);
    const [{ data }, { count: unreadCount }, { count: total }] = await Promise.all([
      q,
      sb.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('read', false),
      sb.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
    ]);
    return ok({ items: ((data ?? []) as Row[]).map(toN), unreadCount: unreadCount ?? 0, total: total ?? 0 });
  }
  const mine = getDb().notifications.filter((n) => n.userId === user.id);
  const items = mine.filter((n) => !unread || !n.read).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  return ok({ items, unreadCount: mine.filter((n) => !n.read).length, total: mine.length });
}, { real: true });

const patchBody = z.object({ ids: z.array(z.string().max(80)).max(500).optional(), all: z.boolean().optional(), read: z.boolean().optional() });

/** PATCH { ids?: string[], all?: boolean, read?: boolean = true } → mark read (or unread with read:false) */
export const PATCH = withUser(async (user, req) => {
  const parsed = patchBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  const { ids, all, read = true } = parsed.data;
  if (isRealData()) {
    if (!all && !ids?.length) return ok({ ok: true, affected: 0 });
    let q = createServiceClient().from('notifications').update({ read }).eq('user_id', user.id);
    if (!all) q = q.in('id', (ids ?? []).filter((x) => UUID.test(x)));
    const { data, error } = await q.select('id');
    if (error) throw error;
    return ok({ ok: true, affected: data?.length ?? 0 });
  }
  let n = 0;
  for (const x of getDb().notifications) if (x.userId === user.id && (all || ids?.includes(x.id))) { x.read = read; n++; }
  return ok({ ok: true, affected: n });
}, { real: true });

/** DELETE { ids } → remove the caller's notifications */
export const DELETE = withUser(async (user, req) => {
  const parsed = z.object({ ids: z.array(z.string().max(80)).min(1).max(500) }).safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  if (isRealData()) {
    const { data, error } = await createServiceClient().from('notifications').delete().eq('user_id', user.id).in('id', parsed.data.ids.filter((x) => UUID.test(x))).select('id');
    if (error) throw error;
    return ok({ ok: true, affected: data?.length ?? 0 });
  }
  const db = getDb();
  const before = db.notifications.length;
  db.notifications = db.notifications.filter((x) => !(x.userId === user.id && parsed.data.ids.includes(x.id)));
  return ok({ ok: true, affected: before - db.notifications.length });
}, { real: true });
