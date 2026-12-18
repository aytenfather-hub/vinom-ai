import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, newId } from '@/lib/server/db';
import { invalid } from '@/lib/server/settings';
import { paymentMethodSchema } from '@/components/settings/schemas';

/** POST — add a (mock-tokenized) card: only brand, last4 and expiry reach the server. */
export const POST = withUser(async (user, req) => {
  await latency(500, 900);
  const parsed = paymentMethodSchema.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  const db = getDb();
  const mine = db.paymentMethods.filter((p) => p.userId === user.id);
  if (mine.length >= 5) return fail(400, 'invalid', 'tooManyCards');
  const { brand, last4, expMonth, expYear, makeDefault } = parsed.data;
  const isDefault = makeDefault || mine.length === 0;
  if (isDefault) mine.forEach((p) => { p.isDefault = false; });
  const pm = { id: newId('pm'), userId: user.id, brand, last4, expMonth, expYear, isDefault };
  db.paymentMethods.push(pm);
  return ok({ paymentMethod: pm });
});
