import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb, newId, nowIso } from '@/lib/server/db';
import { invalid } from '@/lib/server/settings';
import { referralInviteSchema } from '@/components/settings/schemas';

const REWARD = 50;

/** GET — referral code/link, stats and the user's referrals. */
export const GET = withUser(async (user, req) => {
  await latency();
  const db = getDb();
  const profile = db.profiles.get(user.id)!;
  const items = db.referrals.filter((r) => r.referrerId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const code = profile.username.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 10) + REWARD;
  const origin = new URL(req.url).origin;
  return ok({
    code,
    link: `${origin}/signup?ref=${code}`,
    rewardPerPaid: REWARD,
    items,
    stats: {
      invited: items.length,
      joined: items.filter((r) => r.status !== 'invited').length,
      converted: items.filter((r) => r.status === 'paid').length,
      earned: items.reduce((s, r) => s + r.creditsEarned, 0),
    },
  });
});

/** POST { email } — send an invite (mock email). */
export const POST = withUser(async (user, req) => {
  await latency(300, 700);
  const parsed = referralInviteSchema.safeParse(await readJson(req));
  if (!parsed.success) return invalid(parsed.error);
  const db = getDb();
  if (parsed.data.email === user.email) return fail(400, 'invalid', 'inviteSelf');
  if (db.referrals.some((r) => r.referrerId === user.id && r.email === parsed.data.email)) return fail(409, 'invalid', 'alreadyInvited');
  if ([...db.users.values()].some((u) => u.email === parsed.data.email)) return fail(409, 'invalid', 'alreadyMember');
  const ref = { id: newId('ref'), referrerId: user.id, email: parsed.data.email, status: 'invited' as const, creditsEarned: 0, createdAt: nowIso() };
  db.referrals.push(ref);
  return ok({ referral: ref });
});
