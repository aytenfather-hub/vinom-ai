import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { extrasFor, hashPassword, invalid, nowIso, summaryFor, verifyPassword } from '@/lib/server/settings';
import { passwordChangeSchema } from '@/components/settings/schemas';

/**
 * POST { current, next, confirm }. Demo accounts start without a password (any current password is accepted once);
 * after the first change the current password is verified against the stored scrypt hash.
 */
export const POST = withUser(async (user, req) => {
  await latency(400, 800);
  const parsed = passwordChangeSchema.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  const x = extrasFor(user.id);
  if (x.passwordHash && !verifyPassword(parsed.data.current, x.passwordHash)) return fail(400, 'wrong_password', 'wrongPassword');
  x.passwordHash = hashPassword(parsed.data.next);
  x.passwordChangedAt = nowIso();
  return ok({ settings: summaryFor(user) });
});
