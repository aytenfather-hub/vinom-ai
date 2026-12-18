import { z } from 'zod';
import { fail, ok, latency, readJson, withAdmin } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { allModelSlugs, audit, effectiveModel } from '@/lib/server/admin';

type Ctx = { params: Promise<{ slug: string }> };

const body = z.object({
  enabled: z.boolean().optional(),
  perUnit: z.number().int().min(1).max(1000).optional(),
  providerUsdPerUnit: z.number().min(0).max(100).optional(),
  tags: z.array(z.string().trim().min(1).max(20)).max(8).optional(),
  order: z.number().int().min(0).max(999).optional(),
});

/** PATCH /api/admin/models/:slug — stored in db.modelOverrides; serverQuote() honours enabled + perUnit. */
export const PATCH = withAdmin<Ctx>(async (admin, req, { params }) => {
  await latency();
  const { slug } = await params;
  if (!allModelSlugs().includes(slug)) return fail(404, 'not_found');
  const raw = await readJson(req);
  const parsed = body.safeParse(raw);
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const db = getDb();
  const before = effectiveModel(slug);
  const ov = { ...(db.modelOverrides.get(slug) ?? {}) };
  const changes: string[] = [];
  for (const [k, v] of Object.entries(parsed.data) as [keyof typeof parsed.data, unknown][]) {
    if (v === undefined) continue;
    const prev = before[k];
    if (JSON.stringify(prev) === JSON.stringify(v)) continue;
    (ov as Record<string, unknown>)[k] = v;
    changes.push(`${k} ${Array.isArray(prev) ? prev.join('/') : String(prev)} → ${Array.isArray(v) ? v.join('/') : String(v)}`);
  }
  db.modelOverrides.set(slug, ov);
  if (changes.length) audit(admin, 'model.update', slug, changes.join(' · '));
  return ok({ item: effectiveModel(slug) });
});

/** DELETE /api/admin/models/:slug — reset to catalog defaults. */
export const DELETE = withAdmin<Ctx>(async (admin, _req, { params }) => {
  const { slug } = await params;
  if (!allModelSlugs().includes(slug)) return fail(404, 'not_found');
  getDb().modelOverrides.delete(slug);
  audit(admin, 'model.reset', slug);
  return ok({ item: effectiveModel(slug) });
});
