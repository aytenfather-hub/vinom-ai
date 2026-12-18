import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { extrasFor, invalid, nowIso, summaryFor } from '@/lib/server/settings';
import { emailSchema } from '@/components/settings/schemas';

/** POST /api/settings/account/email { email } — sends a (mock) verification link to the new address. */
export const POST = withUser(async (user, req) => {
  await latency(300, 700);
  const parsed = emailSchema.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  const { email } = parsed.data;
  if (email === user.email) return fail(400, 'invalid', 'emailSame');
  if ([...getDb().users.values()].some((u) => u.id !== user.id && u.email === email)) return fail(409, 'email_taken', 'emailTaken');
  const x = extrasFor(user.id);
  x.pendingEmail = email;
  x.emailSentAt = nowIso();
  return ok({ settings: summaryFor(user) });
});

/** DELETE — cancel a pending email change. */
export const DELETE = withUser(async (user) => {
  await latency();
  const x = extrasFor(user.id);
  delete x.pendingEmail;
  delete x.emailSentAt;
  return ok({ settings: summaryFor(user) });
});
