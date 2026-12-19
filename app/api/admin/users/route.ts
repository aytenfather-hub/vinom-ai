import { ok, latency, withAdmin } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { userRow } from '@/lib/server/admin';
import { isRealData } from '@/lib/env';
import { listUsers } from '@/lib/server/admin-users';

/** GET /api/admin/users?q=&status=&plan=&role=&page=1&pageSize=20 */
export const GET = withAdmin(async (_admin, req) => {
  const sp = new URL(req.url).searchParams;
  if (isRealData()) return ok(await listUsers(sp));
  await latency();
  const q = (sp.get('q') ?? '').trim().toLowerCase();
  const status = sp.get('status');
  const plan = sp.get('plan');
  const role = sp.get('role');
  const page = Math.max(1, Number(sp.get('page')) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(sp.get('pageSize')) || 20));
  let rows = [...getDb().users.values()].map(userRow);
  if (q) rows = rows.filter((r) => r.email.toLowerCase().includes(q) || r.displayName.toLowerCase().includes(q) || r.username.toLowerCase().includes(q) || r.id.toLowerCase() === q);
  if (status) rows = rows.filter((r) => r.status === status);
  if (plan) rows = rows.filter((r) => r.planId === plan);
  if (role) rows = rows.filter((r) => r.role === role);
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return ok({ items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize });
}, { real: true });
