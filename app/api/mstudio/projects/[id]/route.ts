import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, nowIso } from '@/lib/server/db';
import { ensureMarketing, loadMarketing, locOf, patchSchema, toMProject } from '@/lib/server/mstudio';

type Ctx = { params: Promise<{ id: string }> };

export const GET = withUser<Ctx>(async (user, req, { params }) => {
  const p = await loadMarketing(user, params);
  if (!p) return fail(404, 'not_found');
  return ok({ project: toMProject(p, locOf(new URL(req.url).searchParams.get('locale'))) });
});

/** PATCH { name?, brief?, scenes?, elements? } */
export const PATCH = withUser<Ctx>(async (user, req, { params }) => {
  await latency(60, 160);
  const p = await loadMarketing(user, params);
  if (!p) return fail(404, 'not_found');
  const parsed = patchSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const b = parsed.data;
  const d = ensureMarketing(p, 'en');
  if (b.name) p.name = b.name;
  if (b.brief) d.brief = { ...d.brief, ...b.brief };
  if (b.scenes) d.scenes = b.scenes;
  if (b.elements) d.elements = { ...d.elements, ...b.elements };
  if (b.brief?.productImage) p.coverUrl = b.brief.productImage;
  p.updatedAt = nowIso();
  return ok({ project: toMProject(p, 'en') });
});

export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  await latency();
  const p = await loadMarketing(user, params);
  if (!p) return fail(404, 'not_found');
  const db = getDb();
  db.projects.delete(p.id);
  db.projectMembers = db.projectMembers.filter((m) => m.projectId !== p.id);
  return ok({ ok: true });
});
