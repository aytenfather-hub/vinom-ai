import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { isRealData } from '@/lib/env';
import { deleteProjectReal, patchProjectReal, projectDetailReal } from '@/lib/server/gen/projects-real';
import { ensureLibraryDemo, projectDetail, projectRole, projectSummary, touchProject } from '@/lib/server/library';

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id — members only (404 otherwise). Includes generations from every active member. */
export const GET = withUser<Ctx>(async (user, _req, { params }) => {
  if (isRealData()) {
    const d = await projectDetailReal(user, (await params).id);
    return d ? ok(d) : fail(404, 'not_found');
  }
  await latency();
  ensureLibraryDemo();
  const p = getDb().projects.get((await params).id);
  if (!projectRole(p, user)) return fail(404, 'not_found');
  return ok(projectDetail(p!, user));
}, { real: true });

const patchBody = z.object({ name: z.string().trim().min(1).max(80).optional(), description: z.string().trim().max(500).optional() });

/** PATCH { name?, description? } — owner or editor. */
export const PATCH = withUser<Ctx>(async (user, req, { params }) => {
  if (isRealData()) {
    const parsed = patchBody.safeParse(await readJson(req));
    if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message ?? 'Invalid body');
    const r = await patchProjectReal(user, (await params).id, parsed.data);
    return r.ok ? ok({ project: r.project }) : fail(r.status, r.code, r.message);
  }
  await latency();
  const p = getDb().projects.get((await params).id);
  const role = projectRole(p, user);
  if (!role) return fail(404, 'not_found');
  if (role === 'viewer') return fail(403, 'forbidden', 'View-only access');
  const parsed = patchBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message ?? 'Invalid body');
  if (parsed.data.name) p!.name = parsed.data.name;
  if (parsed.data.description !== undefined) p!.description = parsed.data.description;
  touchProject(p!);
  return ok({ project: projectSummary(p!, user) });
}, { real: true });

/** DELETE — owner only. Generations stay in the owners' libraries (detached from the project). */
export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  if (isRealData()) {
    const r = await deleteProjectReal(user, (await params).id);
    return r.ok ? ok({ ok: true }) : fail(r.status, r.code, r.message);
  }
  await latency();
  const db = getDb();
  const id = (await params).id;
  const p = db.projects.get(id);
  const role = projectRole(p, user);
  if (!role) return fail(404, 'not_found');
  if (role !== 'owner') return fail(403, 'forbidden', 'Only the owner can delete a project');
  for (const g of db.generations.values()) if (g.projectId === id) g.projectId = undefined;
  db.projectMembers = db.projectMembers.filter((m) => m.projectId !== id);
  db.projects.delete(id);
  return ok({ ok: true });
}, { real: true });
