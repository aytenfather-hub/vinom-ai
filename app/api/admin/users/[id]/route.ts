import { z } from 'zod';
import { fail, ok, latency, readJson, withAdmin } from '@/lib/server/http';
import { getDb, nowIso } from '@/lib/server/db';
import { adminGeneration, audit, getPlan, isPlanId, userRow } from '@/lib/server/admin';
import { isRealData } from '@/lib/env';
import { setPlan, setStatus, userDetail } from '@/lib/server/admin-users';

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/admin/users/:id — profile, plan, wallet, ledger, generations, invoices, tickets. */
export const GET = withAdmin<Ctx>(async (_admin, _req, { params }) => {
  const { id } = await params;
  if (isRealData()) {
    const d = await userDetail(id);
    return d ? ok(d) : fail(404, 'not_found');
  }
  await latency();
  const db = getDb();
  const user = db.users.get(id);
  if (!user) return fail(404, 'not_found');
  const sub = db.subscriptions.get(id);
  return ok({
    user: userRow(user),
    emailVerified: user.emailVerified,
    twoFactorEnabled: user.twoFactorEnabled,
    identities: user.identities,
    profile: db.profiles.get(id) ?? null,
    wallet: db.wallets.get(id) ?? null,
    subscription: sub ?? null,
    plan: getPlan(sub?.planId ?? 'free'),
    ledger: db.ledger.filter((l) => l.userId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100),
    generations: [...db.generations.values()].filter((g) => g.userId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30).map(adminGeneration),
    generationCount: [...db.generations.values()].filter((g) => g.userId === id).length,
    invoices: db.invoices.filter((i) => i.userId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    tickets: [...db.tickets.values()].filter((t) => t.userId === id).map((t) => ({ id: t.id, subject: t.subject, status: t.status, createdAt: t.createdAt })),
    audit: db.audit.filter((a) => a.target === id).slice(0, 20),
  });
}, { real: true });

const patchBody = z.object({
  planId: z.string().optional(),
  status: z.enum(['active', 'suspended', 'banned']).optional(),
  reason: z.string().trim().max(500).optional(),
});

/** PATCH /api/admin/users/:id { planId?, status?, reason? } — change plan, suspend / ban / reactivate. */
const REAL_ERRORS: Record<string, [number, string]> = {
  reason_required: [400, 'A written reason is required'],
  invalid_plan: [400, 'Unknown plan'],
  no_subscription: [404, 'This account has no subscription row'],
  not_found: [404, 'User not found'],
  cannot_change_self: [400, 'You cannot change your own status'],
  cannot_change_admin: [400, 'Admins cannot be suspended or banned here'],
  forbidden: [403, 'Admins only'],
};

export const PATCH = withAdmin<Ctx>(async (admin, req, { params }) => {
  const { id } = await params;
  if (isRealData()) {
    const parsed = patchBody.safeParse(await readJson(req));
    if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
    const { planId, status, reason } = parsed.data;
    for (const [code] of [
      planId !== undefined ? [await setPlan(admin, id, planId, reason ?? '')] : [],
      status !== undefined ? [await setStatus(admin, id, status, reason)] : [],
    ]) {
      if (code && code !== 'ok' && code !== 'unchanged') {
        const [st, msg] = REAL_ERRORS[code] ?? [400, code];
        return fail(st, code, msg);
      }
    }
    const d = await userDetail(id);
    return d ? ok({ user: d.user }) : fail(404, 'not_found');
  }
  await latency();
  const db = getDb();
  const user = db.users.get(id);
  if (!user) return fail(404, 'not_found');
  const parsed = patchBody.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const { planId, status, reason } = parsed.data;
  if (planId !== undefined) {
    if (!isPlanId(planId)) return fail(400, 'invalid_plan');
    const sub = db.subscriptions.get(id);
    if (!sub) return fail(404, 'no_subscription');
    const from = sub.planId;
    if (from !== planId) {
      sub.planId = planId;
      sub.status = 'active';
      sub.cancelAtPeriodEnd = false;
      audit(admin, 'user.plan', id, `${from} → ${planId}${reason ? ` · ${reason}` : ''}`);
    }
  }
  if (status !== undefined && status !== user.status) {
    if (id === admin.id) return fail(400, 'cannot_change_self', 'You cannot change your own status');
    if (status !== 'active' && !reason) return fail(400, 'reason_required', 'A written reason is required');
    const from = user.status;
    user.status = status;
    user.lastSeenAt = nowIso();
    audit(admin, status === 'active' ? 'user.reactivate' : status === 'banned' ? 'user.ban' : 'user.suspend', id, `${from} → ${status}${reason ? ` · ${reason}` : ''}`);
  }
  return ok({ user: userRow(user) });
}, { real: true });
