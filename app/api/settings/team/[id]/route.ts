import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { invalid, teamFor } from '@/lib/server/settings';
import { TEAM_ROLES } from '@/components/settings/schemas';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ role: z.enum(TEAM_ROLES) });

/** PATCH { role } — change a member's role (only within the caller's own team). */
export const PATCH = withUser<Ctx>(async (user, req, { params }) => {
  await latency();
  const { id } = await params;
  const { plan, members } = teamFor(user);
  if (plan.id !== 'business') return fail(403, 'plan_required', 'planRequired');
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  const m = members.find((x) => x.id === id);
  if (!m) return fail(404, 'not_found');
  m.role = parsed.data.role;
  return ok({ member: m });
});

/** DELETE — remove a member / revoke an invite. */
export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  await latency();
  const { id } = await params;
  const { plan, x } = teamFor(user);
  if (plan.id !== 'business') return fail(403, 'plan_required', 'planRequired');
  const before = x.team.length;
  x.team = x.team.filter((m) => m.id !== id);
  if (x.team.length === before) return fail(404, 'not_found');
  return ok({ ok: true });
});
