import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { accessibleProjects, projectSummary } from '@/lib/server/library';
import { pickImage } from '@/lib/samples';
import type { Project } from '@/lib/types';
import { isRealData } from '@/lib/env';
import { createProjectReal, listProjectsReal } from '@/lib/server/gen/projects-real';
import { hiddenSection } from '@/config/availability';

/** GET /api/projects?kind=general|marketing|film&q= — projects the caller owns or is an active member of. */
export const GET = withUser(async (user, req) => {
  if (isRealData()) return ok(await listProjectsReal(user, new URL(req.url).searchParams));
  await latency();
  const sp = new URL(req.url).searchParams;
  let rows = accessibleProjects(user);
  const kind = sp.get('kind'); if (kind) rows = rows.filter((p) => p.kind === kind);
  const q = sp.get('q')?.trim().toLowerCase(); if (q) rows = rows.filter((p) => p.name.toLowerCase().includes(q));
  return ok({ items: rows.map((p) => projectSummary(p, user)) });
}, { real: true });

const createBody = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional(),
  kind: z.enum(['general', 'marketing', 'film']).default('general'),
});

/** POST /api/projects { name, description?, kind? } */
export const POST = withUser(async (user, req) => {
  await latency(200, 450);
  const parsed = createBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message ?? 'Invalid project');
  if (isRealData()) {
    // Marketing and Film projects open in studios that are staff-only for now (config/availability)
    if (parsed.data.kind !== 'general' && hiddenSection(`/app/${parsed.data.kind}`, user.role === 'admin')) return fail(403, 'kind_not_available', 'This project type is not available yet');
    const r = await createProjectReal(user, parsed.data);
    return r.ok ? ok({ project: r.project }, { status: 201 }) : fail(r.status, r.code, r.message);
  }
  const db = getDb();
  if ([...db.projects.values()].filter((p) => p.userId === user.id).length >= 200) return fail(400, 'too_many_projects');
  const now = nowIso();
  const id = newId('prj');
  const p: Project = {
    id, userId: user.id, name: parsed.data.name, kind: parsed.data.kind, description: parsed.data.description ?? '',
    coverUrl: pickImage('16:9', id).file, createdAt: now, updatedAt: now,
  };
  db.projects.set(id, p);
  db.projectMembers.push({ projectId: id, userId: user.id, email: user.email, role: 'owner', status: 'active' });
  return ok({ project: projectSummary(p, user) }, { status: 201 });
}, { real: true });
