import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { filmCreateSchema, ideaName, initialFilm, locOf, toFilmProject } from '@/lib/server/film';
import { createFilmReal, listFilmsReal } from '@/lib/server/film-real';
import { isRealData } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';
import { rateLimit } from '@/lib/server/rate-limit';
import { filmOpenFor } from '@/lib/server/film-real';
import { pickImage } from '@/lib/samples';
import type { Project } from '@/lib/types';

/** GET /api/film/projects?locale= — the caller's film projects. */
export const GET = withUser(async (user, req) => {
  if (isRealData()) {
    if (!(await filmOpenFor(user))) return fail(404, 'not_found');
    return ok({ items: await listFilmsReal(user) });
  }
  await latency();
  const locale = locOf(new URL(req.url).searchParams.get('locale'));
  const rows = [...getDb().projects.values()].filter((p) => p.userId === user.id && p.kind === 'film');
  rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return ok({ items: rows.map((p) => toFilmProject(p, locale)) });
}, { real: true });

/** POST { name?, starter?, storyboard?: { idea, length, style, aspect, characterId? }, locale? } — free: no credits. */
export const POST = withUser(async (user, req) => {
  const parsed = filmCreateSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const locale = locOf(parsed.data.locale);
  if (isRealData()) {
    if (!(await filmOpenFor(user))) return fail(404, 'not_found');
    if (parsed.data.storyboard && !(await featureOn('film.storyboard'))) return fail(503, 'coming_soon', 'Coming soon');
    if (!(await rateLimit('gen:user', user.id))) return fail(429, 'rate_limited', 'Too many requests. Wait a moment and try again.');
    const r = await createFilmReal(user, parsed.data, locale);
    if (!r.ok) return fail(r.status, r.code);
    return ok({ project: r.project }, { status: 201 });
  }
  await latency();
  const db = getDb();
  const n = [...db.projects.values()].filter((p) => p.userId === user.id && p.kind === 'film').length + 1;
  const id = newId('prj');
  const name = parsed.data.name || (parsed.data.storyboard ? ideaName(parsed.data.storyboard.idea) : '') || (locale === 'ar' ? `فيلم ${n}` : `Untitled film ${n}`);
  const p: Project = {
    id, userId: user.id, kind: 'film', name,
    coverUrl: pickImage('21:9', id).file, createdAt: nowIso(), updatedAt: nowIso(),
    data: initialFilm(parsed.data, locale) as unknown as Record<string, unknown>,
  };
  db.projects.set(id, p);
  db.projectMembers.push({ projectId: id, userId: user.id, email: '', role: 'owner', status: 'active' });
  return ok({ project: toFilmProject(p, locale) }, { status: 201 });
}, { real: true });
