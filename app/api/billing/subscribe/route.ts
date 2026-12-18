import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { grant } from '@/lib/server/credits';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { getPlan } from '@/config/plans';

const body = z.object({ planId: z.enum(['free', 'basic', 'pro', 'ultimate', 'business']), interval: z.enum(['monthly', 'yearly']), cancel: z.boolean().optional() });

/** Mock subscription change. Upgrades grant the plan's monthly credits immediately. */
export const POST = withUser(async (user, req) => {
  await latency(500, 900);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_plan');
  const db = getDb();
  const sub = db.subscriptions.get(user.id)!;
  if (parsed.data.cancel) {
    sub.cancelAtPeriodEnd = true;
    return ok({ ok: true, subscription: sub });
  }
  const plan = getPlan(parsed.data.planId);
  const prev = getPlan(sub.planId);
  sub.planId = plan.id;
  sub.interval = parsed.data.interval;
  sub.cancelAtPeriodEnd = false;
  sub.status = 'active';
  sub.currentPeriodEnd = new Date(Date.now() + (parsed.data.interval === 'yearly' ? 365 : 30) * 864e5).toISOString();
  if (plan.priceMonthly > 0) {
    const price = parsed.data.interval === 'yearly' ? plan.priceYearly * 12 : plan.priceMonthly;
    db.invoices.unshift({ id: newId('inv'), userId: user.id, number: `VN-${Date.now().toString().slice(-7)}`, amountUsd: price, description: `${plan.name.en} plan · ${parsed.data.interval}`, status: 'paid', createdAt: nowIso() });
  }
  if (plan.monthlyCredits > prev.monthlyCredits) grant(user.id, plan.monthlyCredits, 'subscription', `${plan.name.en} plan — monthly credits`);
  return ok({ ok: true, subscription: sub });
});
