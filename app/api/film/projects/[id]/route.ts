import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, nowIso } from '@/lib/server/db';
import { ensureFilm, filmPatchSchema, loadFilm, locOf, toFilmProject } from '@/lib/server/film';
import { deleteFilmReal, filmOpenFor, getFilmReal, patchFilmReal } from '@/lib/server/film-real';
import { isRealData } from '@/lib/env';

type Ctx = { params: Promise<{ id: string }> };

export const GET = withUser<Ctx>(async (user, req, { params }) => {
  if (isRealData()) {
    const f = (await filmOpenFor(user)) ? await getFilmReal(user, (await params).id) : null;
    return f ? ok({ project: f }) : fail(404, 'not_found');
  }
  const p = await loadFilm(user, params);
  if (!p) return fail(404, 'not_found');
  return ok({ project: toFilmProject(p, locOf(new URL(req.url).searchParams.get('locale'))) });
}, { real: true });

/** PATCH { name?, scenes?, settings?, audio? } — autosave from the editor. */
export const PATCH = withUser<Ctx>(async (user, req, { params }) => {
  const parsed = filmPatchSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  if (isRealData()) {
    if (!(await filmOpenFor(user))) return fail(404, 'not_found');
    const r = await patchFilmReal(user, (await params).id, parsed.data);
    return r.ok ? ok({ project: r.project }) : fail(r.status, r.code);
  }
  await latency(40, 120);
  const p = await loadFilm(user, params);
  if (!p) return fail(404, 'not_found');
  const d = ensureFilm(p, 'en');
  const b = parsed.data;
  if (b.name) p.name = b.name;
  if (b.scenes) {
    d.scenes = b.scenes;
    const firstKey = b.scenes.flatMap((s) => s.shots).find((s) => s.keyframe)?.keyframe;
    if (firstKey) p.coverUrl = firstKey;
  }
  if (b.settings) d.settings = b.settings;
  if (b.audio !== undefined) d.audio = b.audio;
  p.updatedAt = nowIso();
  return ok({ project: toFilmProject(p, 'en') });
}, { real: true });

export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  if (isRealData()) {
    if (!(await filmOpenFor(user))) return fail(404, 'not_found');
    const r = await deleteFilmReal(user, (await params).id);
    return r.ok ? ok({ ok: true }) : fail(r.status, r.code);
  }
  await latency();
  const p = await loadFilm(user, params);
  if (!p) return fail(404, 'not_found');
  const db = getDb();
  db.projects.delete(p.id);
  db.projectMembers = db.projectMembers.filter((m) => m.projectId !== p.id);
  return ok({ ok: true });
}, { real: true });
