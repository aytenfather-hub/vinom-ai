import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { projectRole, touchProject } from '@/lib/server/library';
import { isRealData } from '@/lib/env';
import { projectItemsReal } from '@/lib/server/gen/projects-real';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ generationIds: z.array(z.string().max(80)).min(1).max(100), action: z.enum(['add', 'remove']).default('add') });

/**
 * POST /api/projects/:id/items { generationIds, action: 'add'|'remove' }
 * Owner/editor only; a member can only attach/detach THEIR OWN generations (others' ids are ignored).
 */
export const POST = withUser<Ctx>(async (user, req, { params }) => {
  if (isRealData()) {
    const parsed = body.safeParse(await readJson(req));
    if (!parsed.success) return fail(400, 'invalid_body');
    const r = await projectItemsReal(user, (await params).id, parsed.data);
    return r.ok ? ok({ ok: true, affected: r.affected }) : fail(r.status, r.code, r.message);
  }
  await latency();
  const db = getDb();
  const p = db.projects.get((await params).id);
  const role = projectRole(p, user);
  if (!role) return fail(404, 'not_found');
  if (role === 'viewer') return fail(403, 'forbidden', 'View-only access');
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  let n = 0;
  for (const id of parsed.data.generationIds) {
    const g = db.generations.get(id);
    if (!g || g.userId !== user.id || g.deletedAt) continue;
    if (parsed.data.action === 'add') g.projectId = p!.id;
    else if (g.projectId === p!.id) g.projectId = undefined;
    n++;
  }
  touchProject(p!);
  return ok({ ok: true, affected: n });
}, { real: true });
