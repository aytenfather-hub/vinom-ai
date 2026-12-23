import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { grant } from '@/lib/server/credits';
import { INTERESTS, USE_CASES, WELCOME_BONUS } from '@/components/auth/onboarding-options';
import { isRealData } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import { claimWelcomeBonus } from '@/lib/server/auth/credits-real';
import type { Json } from '@/lib/supabase/types';


const body = z.object({
  interests: z.array(z.enum(INTERESTS)).min(1).max(INTERESTS.length),
  useCase: z.enum(USE_CASES),
});

/**
 * Save onboarding answers and grant the one-time welcome bonus.
 * Idempotent per user: the bonus is keyed by a ledger ref, so repeated calls never grant twice.
 */
export const POST = withUser(async (user, req) => {
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_onboarding', parsed.error.issues[0]?.message ?? 'Invalid');
  if (isRealData()) {
    // Answers go into the caller's own profile (id from the validated session); the gift amount is the server's.
    const sdb = createServiceClient();
    const { data: row, error } = await sdb.from('profiles').select('preferences, onboarded_at').eq('user_id', user.id).single();
    if (error) throw error;
    const prefs = row.preferences && typeof row.preferences === 'object' && !Array.isArray(row.preferences) ? (row.preferences as Record<string, Json>) : {};
    const onboarding = { interests: [...new Set(parsed.data.interests)], useCase: parsed.data.useCase };
    const { error: saveError } = await sdb
      .from('profiles')
      .update({ preferences: { ...prefs, onboarding }, onboarded_at: row.onboarded_at ?? new Date().toISOString() })
      .eq('user_id', user.id);
    if (saveError) throw saveError;
    return ok(await claimWelcomeBonus(user.id));
  }
  await latency(400, 800);
  const db = getDb();
  const profile = db.profiles.get(user.id);
  if (!profile) return fail(404, 'not_found');
  profile.interests = [...new Set(parsed.data.interests)];
  profile.useCase = parsed.data.useCase;
  profile.onboarded = true;
  const ref = `welcome:${user.id}`;
  const already = db.ledger.some((l) => l.userId === user.id && l.ref === ref);
  // the trial replaces the welcome gift (demo mode follows config/plans like the database does)
  const trialRuns = db.ledger.some((l) => l.userId === user.id && l.ref === `trial:${user.id}`);
  if (!already && !trialRuns) grant(user.id, WELCOME_BONUS, 'bonus', 'Welcome gift', ref);
  const wallet = db.wallets.get(user.id);
  return ok({ granted: already || trialRuns ? 0 : WELCOME_BONUS, alreadyClaimed: already || trialRuns, balance: wallet?.balance ?? 0 });
}, { real: true });
