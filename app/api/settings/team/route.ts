import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { invalid, teamFor } from '@/lib/server/settings';
import { teamInviteSchema } from '@/components/settings/schemas';

/** GET — team (Business plan only; other plans get { allowed:false } for the upgrade prompt). */
export const GET = withUser(async (user) => {
  await latency();
  const { plan, members } = teamFor(user);
  if (plan.id !== 'business') return ok({ allowed: false, seats: plan.teamSeats, members: [] });
  const db = getDb();
  const profile = db.profiles.get(user.id)!;
  const wallet = db.wallets.get(user.id)!;
  return ok({
    allowed: true,
    seats: plan.teamSeats,
    members,
    owner: { email: user.email, name: profile.displayName },
    pool: { balance: wallet.balance, usedThisMonth: members.reduce((s, m) => s + m.creditsUsed, 0) },
  });
});

/** POST { email, role } — invite a member (uses a seat). */
export const POST = withUser(async (user, req) => {
  await latency(300, 700);
  const { plan, members } = teamFor(user);
  if (plan.id !== 'business') return fail(403, 'plan_required', 'planRequired');
  const parsed = teamInviteSchema.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  if (parsed.data.email === user.email || members.some((m) => m.email === parsed.data.email)) return fail(409, 'invalid', 'alreadyMember');
  if (members.length + 1 >= plan.teamSeats) return fail(400, 'invalid', 'noSeats');
  const m = { id: newId('tm'), email: parsed.data.email, role: parsed.data.role, status: 'invited' as const, addedAt: nowIso(), creditsUsed: 0 };
  members.push(m);
  return ok({ member: m });
});
