import { fail, latency, ok, withUser } from '@/lib/server/http';
import { nowIso } from '@/lib/server/db';
import { ensureFilm, loadFilm, startFilmExport, toFilmProject } from '@/lib/server/film';

type Ctx = { params: Promise<{ id: string }> };

/** POST — combine the generated shots into one film (mock render). Included in the plan: no credits. */
export const POST = withUser<Ctx>(async (user, _req, { params }) => {
  await latency();
  const p = await loadFilm(user, params);
  if (!p) return fail(404, 'not_found');
  const d = ensureFilm(p, 'en');
  const r = startFilmExport(user.id, d);
  if ('error' in r) return fail(409, r.error, 'Generate at least one shot first');
  p.updatedAt = nowIso();
  return ok({ export: r, project: toFilmProject(p, 'en') }, { status: 201 });
});

/** DELETE — dismiss the last export. */
export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  const p = await loadFilm(user, params);
  if (!p) return fail(404, 'not_found');
  ensureFilm(p, 'en').export = null;
  return ok({ project: toFilmProject(p, 'en') });
});
