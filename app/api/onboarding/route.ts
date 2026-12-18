import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { grant } from '@/lib/server/credits';
import { INTERESTS, USE_CASES, WELCOME_BONUS } from '@/components/auth/onboarding-options';


const body = z.object({
  interests: z.array(z.enum(INTERESTS)).min(1).max(INTERESTS.length),
  useCase: z.enum(USE_CASES),
});

/**
 * Save onboarding answers and grant the one-time welcome bonus.
 * Idempotent per user: the bonus is keyed by a ledger ref, so repeated calls never grant twice.
 */
export const POST = withUser(async (user, req) => {
  await latency(400, 800);
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_onboarding', parsed.error.issues[0]?.message ?? 'Invalid');
  const db = getDb();
  const profile = db.profiles.get(user.id);
  if (!profile) return fail(404, 'not_found');
  profile.interests = [...new Set(parsed.data.interests)];
  profile.useCase = parsed.data.useCase;
  profile.onboarded = true;
  const ref = `welcome:${user.id}`;
  const already = db.ledger.some((l) => l.userId === user.id && l.ref === ref);
  if (!already) grant(user.id, WELCOME_BONUS, 'bonus', 'Welcome gift', ref);
  const wallet = db.wallets.get(user.id);
  return ok({ granted: already ? 0 : WELCOME_BONUS, alreadyClaimed: already, balance: wallet?.balance ?? 0 });
});
