import { z } from 'zod';
import { fail, ok, readJson, withAdmin } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { getSession, setSession } from '@/lib/server/session';
import { audit } from '@/lib/server/admin';

const body = z.object({ userId: z.string().min(1).max(64), reason: z.string().trim().max(300).optional() });

/** POST /api/admin/impersonate { userId } — start a support session as the user (audited). */
export const POST = withAdmin(async (admin, req) => {
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body');
  const target = getDb().users.get(parsed.data.userId);
  if (!target) return fail(404, 'not_found');
  if (target.id === admin.id) return fail(400, 'cannot_impersonate_self');
  if (target.role === 'admin') return fail(403, 'cannot_impersonate_admin', 'Admins cannot be impersonated');
  if (target.status !== 'active') return fail(400, 'user_inactive', 'Only active users can be impersonated');
  await setSession(target.id, admin.id);
  audit(admin, 'user.impersonate.start', target.id, parsed.data.reason || undefined);
  return ok({ ok: true, redirect: '/app' });
});

/**
 * DELETE /api/admin/impersonate — end the support session and restore the admin's own session.
 * Cannot use withAdmin: the current session belongs to the impersonated user. Instead the signed session must carry
 * an `impersonator` that is still an active admin.
 */
export async function DELETE() {
  const s = await getSession();
  if (!s?.impersonator) return fail(400, 'not_impersonating');
  const admin = getDb().users.get(s.impersonator);
  if (!admin || admin.role !== 'admin' || admin.status !== 'active') return fail(403, 'forbidden', 'Admins only');
  await setSession(admin.id);
  audit({ id: admin.id }, 'user.impersonate.stop', s.userId);
  return ok({ ok: true, redirect: '/admin/users' });
}
