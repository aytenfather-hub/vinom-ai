import { fail, latency, ok, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { extrasFor, summaryFor } from '@/lib/server/settings';

/** POST — demo stand-in for clicking the verification link in the email. */
export const POST = withUser(async (user) => {
  await latency();
  const x = extrasFor(user.id);
  const row = getDb().users.get(user.id);
  if (!row || !x.pendingEmail) return fail(400, 'invalid', 'noPendingEmail');
  if ([...getDb().users.values()].some((u) => u.id !== user.id && u.email === x.pendingEmail)) return fail(409, 'email_taken', 'emailTaken');
  row.email = x.pendingEmail;
  row.emailVerified = true;
  delete x.pendingEmail;
  delete x.emailSentAt;
  return ok({ email: row.email, settings: summaryFor(row) });
});
