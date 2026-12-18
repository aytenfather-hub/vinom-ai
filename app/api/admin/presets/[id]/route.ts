import { z } from 'zod';
import { fail, ok, latency, readJson, withAdmin } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { getPreset } from '@/lib/catalog/presets';
import { audit, effectivePreset } from '@/lib/server/admin';

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({
  enabled: z.boolean().optional(),
  featured: z.boolean().optional(),
  nameEn: z.string().trim().max(80).optional(),
  nameAr: z.string().trim().max(80).optional(),
});

/** PATCH /api/admin/presets/:id — stored in db.presetOverrides. Empty name = reset to catalog name. */
export const PATCH = withAdmin<Ctx>(async (admin, req, { params }) => {
  await latency();
  const { id } = await params;
  if (!getPreset(id)) return fail(404, 'not_found');
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  const db = getDb();
  const before = effectivePreset(id);
  const ov = { ...(db.presetOverrides.get(id) ?? {}) } as Record<string, unknown>;
  const changes: string[] = [];
  const d = parsed.data;
  if (d.enabled !== undefined && d.enabled !== before.enabled) { ov.enabled = d.enabled; changes.push(`enabled → ${d.enabled}`); }
  if (d.featured !== undefined && d.featured !== before.featured) { ov.featured = d.featured; changes.push(`featured → ${d.featured}`); }
  if (d.nameEn !== undefined && d.nameEn !== before.name.en) { if (d.nameEn) ov.nameEn = d.nameEn; else delete ov.nameEn; changes.push(`name.en → ${d.nameEn || '(default)'}`); }
  if (d.nameAr !== undefined && d.nameAr !== before.name.ar) { if (d.nameAr) ov.nameAr = d.nameAr; else delete ov.nameAr; changes.push(`name.ar → ${d.nameAr || '(default)'}`); }
  db.presetOverrides.set(id, ov);
  if (changes.length) audit(admin, 'preset.update', id, changes.join(' · '));
  return ok({ item: effectivePreset(id) });
});
