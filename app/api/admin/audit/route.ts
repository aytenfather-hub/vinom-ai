import { ok, latency, withAdmin } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { profileName } from '@/lib/server/admin';

/** GET /api/admin/audit?actor=&action=&q=&from=&to=&page=&pageSize= — read-only audit log (newest first). */
export const GET = withAdmin(async (_admin, req) => {
  await latency();
  const sp = new URL(req.url).searchParams;
  const actor = sp.get('actor');
  const action = (sp.get('action') ?? '').trim().toLowerCase();
  const q = (sp.get('q') ?? '').trim().toLowerCase();
  const from = sp.get('from');
  const to = sp.get('to');
  const page = Math.max(1, Number(sp.get('page')) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(sp.get('pageSize')) || 25));
  const all = [...getDb().audit].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  let rows = all;
  if (actor) rows = rows.filter((a) => a.adminId === actor);
  if (action) rows = rows.filter((a) => a.action.toLowerCase().startsWith(action));
  if (q) rows = rows.filter((a) => a.target.toLowerCase().includes(q) || (a.details ?? '').toLowerCase().includes(q));
  if (from) rows = rows.filter((a) => a.createdAt.slice(0, 10) >= from);
  if (to) rows = rows.filter((a) => a.createdAt.slice(0, 10) <= to);
  const actors = [...new Set(all.map((a) => a.adminId))].map((id) => ({ id, name: profileName(id).displayName }));
  const actions = [...new Set(all.map((a) => a.action))].sort();
  const items = rows.slice((page - 1) * pageSize, page * pageSize).map((a) => ({ ...a, actor: profileName(a.adminId) }));
  return ok({ items, total: rows.length, page, pageSize, actors, actions });
});
