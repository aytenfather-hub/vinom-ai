import { latency, ok, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';

/** GET — the signed-in user's invoices and payment methods. */
export const GET = withUser(async (user) => {
  await latency();
  const db = getDb();
  const invoices = db.invoices.filter((i) => i.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const paymentMethods = db.paymentMethods.filter((p) => p.userId === user.id);
  return ok({ invoices, paymentMethods });
});
