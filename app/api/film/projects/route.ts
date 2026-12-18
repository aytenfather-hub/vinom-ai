import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { filmCreateSchema, locOf, starterFilm, toFilmProject } from '@/lib/server/film';
import { pickImage } from '@/lib/samples';
import type { Project } from '@/lib/types';

/** GET /api/film/projects?locale= — the caller's film projects. */
export const GET = withUser(async (user, req) => {
  await latency();
  const locale = locOf(new URL(req.url).searchParams.get('locale'));
  const rows = [...getDb().projects.values()].filter((p) => p.userId === user.id && p.kind === 'film');
  rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return ok({ items: rows.map((p) => toFilmProject(p, locale)) });
});

/** POST { name?, starter?, locale? } */
export const POST = withUser(async (user, req) => {
  await latency();
  const parsed = filmCreateSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const locale = locOf(parsed.data.locale);
  const db = getDb();
  const n = [...db.projects.values()].filter((p) => p.userId === user.id && p.kind === 'film').length + 1;
  const id = newId('prj');
  const p: Project = {
    id, userId: user.id, kind: 'film', name: parsed.data.name || (locale === 'ar' ? `فيلم ${n}` : `Untitled film ${n}`),
    coverUrl: pickImage('21:9', id).file, createdAt: nowIso(), updatedAt: nowIso(),
    data: starterFilm(locale, !parsed.data.starter) as unknown as Record<string, unknown>,
  };
  db.projects.set(id, p);
  db.projectMembers.push({ projectId: id, userId: user.id, email: '', role: 'owner', status: 'active' });
  return ok({ project: toFilmProject(p, locale) }, { status: 201 });
});
