import { ok, latency, withAdmin } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { refreshGeneration } from '@/lib/server/jobs';
import { adminGeneration, profileName } from '@/lib/server/admin';
import { isRealData } from '@/lib/env';
import { adminListGenerations } from '@/lib/server/gen/admin';

/** GET /api/admin/generations?status=&model=&user=&kind=&from=&to=&q=&page=&pageSize= */
export const GET = withAdmin(async (_admin, req) => {
  const sp = new URL(req.url).searchParams;
  if (isRealData()) return ok(await adminListGenerations(sp));
  await latency();
  const status = sp.get('status');
  const model = sp.get('model');
  const userQ = (sp.get('user') ?? '').trim().toLowerCase();
  const q = (sp.get('q') ?? '').trim().toLowerCase();
  const kind = sp.get('kind');
  const from = sp.get('from');
  const to = sp.get('to');
  const page = Math.max(1, Number(sp.get('page')) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(sp.get('pageSize')) || 20));
  const db = getDb();
  const active = [...db.generations.values()].filter((g) => g.status === 'queued' || g.status === 'running');
  await Promise.all(active.map(refreshGeneration));
  let rows = [...db.generations.values()].filter((g) => !g.deletedAt);
  if (status) rows = rows.filter((g) => g.status === status);
  if (model) rows = rows.filter((g) => g.model === model);
  if (userQ) rows = rows.filter((g) => { const p = profileName(g.userId); return g.userId === userQ || p.username.toLowerCase().includes(userQ) || p.displayName.toLowerCase().includes(userQ) || (db.users.get(g.userId)?.email ?? '').toLowerCase().includes(userQ); });
  if (q) rows = rows.filter((g) => g.prompt.toLowerCase().includes(q) || g.id.toLowerCase() === q);
  if (from) rows = rows.filter((g) => g.createdAt.slice(0, 10) >= from);
  if (to) rows = rows.filter((g) => g.createdAt.slice(0, 10) <= to);
  let mapped = rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(adminGeneration);
  if (kind) mapped = mapped.filter((g) => g.kind === kind);
  const models = [...new Set([...db.generations.values()].map((g) => g.model))].sort();
  return ok({ items: mapped.slice((page - 1) * pageSize, page * pageSize), total: mapped.length, page, pageSize, models });
}, { real: true });
