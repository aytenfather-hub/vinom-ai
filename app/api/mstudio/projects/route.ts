import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { coverFor, createSchema, defaultMarketingData, locOf, toMProject } from '@/lib/server/mstudio';
import type { Project } from '@/lib/types';

/** GET /api/mstudio/projects?locale=en|ar — the caller's marketing projects (newest first). */
export const GET = withUser(async (user, req) => {
  await latency();
  const locale = locOf(new URL(req.url).searchParams.get('locale'));
  const rows = [...getDb().projects.values()].filter((p) => p.userId === user.id && p.kind === 'marketing');
  rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return ok({ items: rows.map((p) => toMProject(p, locale)) });
});

/** POST { name?, brief?, locale? } → creates a marketing project with a starter scene list. */
export const POST = withUser(async (user, req) => {
  await latency();
  const parsed = createSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const { name, brief, locale: l } = parsed.data;
  const locale = locOf(l);
  const db = getDb();
  const count = [...db.projects.values()].filter((p) => p.userId === user.id && p.kind === 'marketing').length;
  const id = newId('prj');
  const data = defaultMarketingData(locale, brief);
  const fallback = locale === 'ar' ? `إعلان ${count + 1}` : `Ad project ${count + 1}`;
  const p: Project = {
    id, userId: user.id, kind: 'marketing', name: name || data.brief.productName || fallback,
    coverUrl: data.brief.productImage ?? coverFor(id, data.brief.aspectRatio === '16:9' ? '16:9' : '4:5'),
    createdAt: nowIso(), updatedAt: nowIso(), data: data as unknown as Record<string, unknown>,
  };
  db.projects.set(id, p);
  db.projectMembers.push({ projectId: id, userId: user.id, email: '', role: 'owner', status: 'active' });
  return ok({ project: toMProject(p, locale) }, { status: 201 });
});
