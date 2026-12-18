import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, nowIso } from '@/lib/server/db';
import { ensureFilm, filmPatchSchema, loadFilm, locOf, toFilmProject } from '@/lib/server/film';

type Ctx = { params: Promise<{ id: string }> };

export const GET = withUser<Ctx>(async (user, req, { params }) => {
  const p = await loadFilm(user, params);
  if (!p) return fail(404, 'not_found');
  return ok({ project: toFilmProject(p, locOf(new URL(req.url).searchParams.get('locale'))) });
});

/** PATCH { name?, scenes?, settings? } — autosave from the editor. */
export const PATCH = withUser<Ctx>(async (user, req, { params }) => {
  await latency(40, 120);
  const p = await loadFilm(user, params);
  if (!p) return fail(404, 'not_found');
  const parsed = filmPatchSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const d = ensureFilm(p, 'en');
  const b = parsed.data;
  if (b.name) p.name = b.name;
  if (b.scenes) {
    d.scenes = b.scenes;
    const firstKey = b.scenes.flatMap((s) => s.shots).find((s) => s.keyframe)?.keyframe;
    if (firstKey) p.coverUrl = firstKey;
  }
  if (b.settings) d.settings = b.settings;
  p.updatedAt = nowIso();
  return ok({ project: toFilmProject(p, 'en') });
});

export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  await latency();
  const p = await loadFilm(user, params);
  if (!p) return fail(404, 'not_found');
  const db = getDb();
  db.projects.delete(p.id);
  db.projectMembers = db.projectMembers.filter((m) => m.projectId !== p.id);
  return ok({ ok: true });
});
