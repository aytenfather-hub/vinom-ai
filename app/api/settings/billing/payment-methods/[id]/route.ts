import { fail, latency, ok, owned, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';

type Ctx = { params: Promise<{ id: string }> };

/** PATCH — make this card the default. */
export const PATCH = withUser<Ctx>(async (user, _req, { params }) => {
  await latency();
  const { id } = await params;
  const db = getDb();
  const pm = db.paymentMethods.find((p) => p.id === id);
  if (!owned(pm, user)) return fail(404, 'not_found');
  db.paymentMethods.forEach((p) => { if (p.userId === user.id) p.isDefault = p.id === id; });
  return ok({ ok: true });
});

/** DELETE — remove a card. The default card can't be removed while a paid plan is active and it's the only one. */
export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  await latency();
  const { id } = await params;
  const db = getDb();
  const pm = db.paymentMethods.find((p) => p.id === id);
  if (!owned(pm, user)) return fail(404, 'not_found');
  const mine = db.paymentMethods.filter((p) => p.userId === user.id);
  const paid = db.subscriptions.get(user.id)?.planId !== 'free';
  if (paid && mine.length === 1) return fail(400, 'invalid', 'lastCard');
  db.paymentMethods = db.paymentMethods.filter((p) => p.id !== id);
  if (pm.isDefault) {
    const next = db.paymentMethods.find((p) => p.userId === user.id);
    if (next) next.isDefault = true;
  }
  return ok({ ok: true });
});
