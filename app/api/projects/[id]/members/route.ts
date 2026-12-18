import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, newId, nowIso } from '@/lib/server/db';
import type { Project } from '@/lib/types';
import { memberView, projectMembers, projectRole, touchProject } from '@/lib/server/library';

type Ctx = { params: Promise<{ id: string }> };

const inviteBody = z.object({ email: z.email().max(160).transform((s) => s.toLowerCase()), role: z.enum(['viewer', 'editor']) });
const roleBody = z.object({ email: z.email().max(160).transform((s) => s.toLowerCase()), role: z.enum(['viewer', 'editor']) });
const removeBody = z.object({ email: z.email().max(160).transform((s) => s.toLowerCase()) });

/** Resolves the project for its owner, or the error Response to return (404 for non-members, 403 for members). */
async function ownerOnly(user: { id: string }, params: Ctx['params']): Promise<{ p: Project } | { error: Response }> {
  const p = getDb().projects.get((await params).id);
  const role = projectRole(p, user);
  if (!role || !p) return { error: fail(404, 'not_found') };
  if (role !== 'owner') return { error: fail(403, 'forbidden', 'Only the owner can manage members') };
  return { p };
}

/** GET members — any member. */
export const GET = withUser<Ctx>(async (user, _req, { params }) => {
  const p = getDb().projects.get((await params).id);
  if (!projectRole(p, user)) return fail(404, 'not_found');
  return ok({ items: projectMembers(p!).map(memberView) });
});

/** POST { email, role } — owner invites by email (mock: pending invitation; no email is sent in Phase 1). */
export const POST = withUser<Ctx>(async (user, req, { params }) => {
  await latency(250, 500);
  const r = await ownerOnly(user, params);
  if ('error' in r) return r.error;
  const parsed = inviteBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_email', 'Enter a valid email');
  const db = getDb();
  const { email, role } = parsed.data;
  if (projectMembers(r.p).some((m) => m.email.toLowerCase() === email)) return fail(409, 'already_member', 'Already a member or invited');
  if (db.projectMembers.filter((m) => m.projectId === r.p.id).length >= 50) return fail(400, 'too_many_members');
  const invitee = [...db.users.values()].find((u) => u.email.toLowerCase() === email);
  const m = { projectId: r.p.id, userId: invitee?.id, email, role, status: 'invited' as const };
  db.projectMembers.push(m);
  if (invitee) {
    const inviter = db.profiles.get(user.id);
    db.notifications.unshift({
      id: newId('ntf'), userId: invitee.id, kind: 'product_update', title: `${inviter?.displayName ?? 'Someone'} invited you to “${r.p.name}”`,
      body: `Role: ${role}`, href: '/app/projects', read: false, createdAt: nowIso(),
    });
  }
  touchProject(r.p);
  return ok({ member: memberView(m) }, { status: 201 });
});

/** PATCH { email, role } — owner changes a member's role (owner row is immutable). */
export const PATCH = withUser<Ctx>(async (user, req, { params }) => {
  await latency();
  const r = await ownerOnly(user, params);
  if ('error' in r) return r.error;
  const parsed = roleBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  const m = getDb().projectMembers.find((x) => x.projectId === r.p.id && x.email.toLowerCase() === parsed.data.email);
  if (!m) return fail(404, 'member_not_found');
  if (m.role === 'owner') return fail(400, 'owner_role', 'The owner role cannot be changed');
  m.role = parsed.data.role;
  return ok({ member: memberView(m) });
});

/** DELETE { email } — owner removes a member or cancels an invitation. */
export const DELETE = withUser<Ctx>(async (user, req, { params }) => {
  await latency();
  const r = await ownerOnly(user, params);
  if ('error' in r) return r.error;
  const parsed = removeBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  const db = getDb();
  const m = db.projectMembers.find((x) => x.projectId === r.p.id && x.email.toLowerCase() === parsed.data.email);
  if (!m) return fail(404, 'member_not_found');
  if (m.role === 'owner') return fail(400, 'owner_role', 'The owner cannot be removed');
  db.projectMembers = db.projectMembers.filter((x) => x !== m);
  return ok({ ok: true });
});
