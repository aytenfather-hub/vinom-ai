import { z } from 'zod';
import { fail, ok, latency, readJson, withAdmin } from '@/lib/server/http';
import { getDb, nowIso } from '@/lib/server/db';
import { audit } from '@/lib/server/admin';
import { isRealData } from '@/lib/env';
import { deleteFlag, patchFlag } from '@/lib/server/admin-users';

type Ctx = { params: Promise<{ key: string }> };
const body = z.object({
  description: z.string().trim().max(200).optional(),
  enabled: z.boolean().optional(),
  rolloutPercent: z.number().int().min(0).max(100).optional(),
});

/** PATCH /api/admin/flags/:key */
export const PATCH = withAdmin<Ctx>(async (admin, req, { params }) => {
  const { key } = await params;
  if (isRealData()) {
    const parsed = body.safeParse(await readJson(req));
    if (!parsed.success) return fail(400, 'invalid_body');
    const item = await patchFlag(admin, key, parsed.data);
    return item ? ok({ item }) : fail(404, 'not_found');
  }
  await latency(60, 160);
  const db = getDb();
  const f = db.flags.get(key);
  if (!f) return fail(404, 'not_found');
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  const d = parsed.data;
  const changes: string[] = [];
  if (d.enabled !== undefined && d.enabled !== f.enabled) { changes.push(d.enabled ? 'on' : 'off'); f.enabled = d.enabled; }
  if (d.rolloutPercent !== undefined && d.rolloutPercent !== f.rolloutPercent) { changes.push(`${f.rolloutPercent}% → ${d.rolloutPercent}%`); f.rolloutPercent = d.rolloutPercent; }
  if (d.description !== undefined && d.description !== f.description) { changes.push('description'); f.description = d.description; }
  if (changes.length) { f.updatedAt = nowIso(); audit(admin, 'flag.update', key, changes.join(' · ')); }
  return ok({ item: f });
}, { real: true });

/** DELETE /api/admin/flags/:key */
export const DELETE = withAdmin<Ctx>(async (admin, _req, { params }) => {
  const { key } = await params;
  if (isRealData()) return (await deleteFlag(admin, key)) ? ok({ ok: true }) : fail(404, 'not_found');
  const db = getDb();
  if (!db.flags.delete(key)) return fail(404, 'not_found');
  audit(admin, 'flag.delete', key);
  return ok({ ok: true });
}, { real: true });
