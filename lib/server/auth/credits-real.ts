import 'server-only';
import { NotConfiguredError } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import { WELCOME_BONUS } from '@/components/auth/onboarding-options';

/**
 * Free-plan daily credits, at most once per UTC day (the database decides, service role only).
 * Called on every sign-in (email link, password, Google, 2FA code), when the app loads (/api/me)
 * and on the onboarding page, so a brand-new account has its credits before it does anything.
 * Never throws: a failed grant must not block signing in. Returns the credits granted now.
 */
export async function grantDailyCredits(userId: string): Promise<number> {
  try {
    const { data, error } = await createServiceClient().rpc('grant_daily_credits', { p_user: userId });
    if (error) throw error;
    return data ?? 0;
  } catch (e) {
    if (!(e instanceof NotConfiguredError)) console.error('[credits] daily grant failed', e instanceof Error ? e.message : e);
    return 0;
  }
}

const welcomeRef = (userId: string) => `welcome:${userId}`;

/** Balance and whether the one-time welcome gift was already claimed. */
export async function welcomeState(userId: string) {
  const db = createServiceClient();
  const [wallet, claimed] = await Promise.all([
    db.from('wallets').select('balance').eq('user_id', userId).single(),
    db.from('credit_ledger').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('kind', 'bonus').eq('ref', welcomeRef(userId)),
  ]);
  if (wallet.error) throw wallet.error;
  if (claimed.error) throw claimed.error;
  return { balance: wallet.data.balance, alreadyClaimed: (claimed.count ?? 0) > 0 };
}

/**
 * The one-time welcome gift. The amount is fixed here on the server; the database allows one
 * 'bonus' ledger row per ref (unique index), and grant_credits runs in one transaction, so two
 * clicks or two tabs can never grant it twice: the second attempt changes nothing.
 */
export async function claimWelcomeBonus(userId: string): Promise<{ granted: number; alreadyClaimed: boolean; balance: number }> {
  const db = createServiceClient();
  const { data, error } = await db.rpc('grant_credits', {
    p_user: userId,
    p_amount: WELCOME_BONUS,
    p_kind: 'bonus',
    p_description: 'Welcome gift',
    p_ref: welcomeRef(userId),
  });
  if (!error) return { granted: WELCOME_BONUS, alreadyClaimed: false, balance: data };
  if (error.code !== '23505') throw error; // 23505 = unique violation: already claimed
  const state = await welcomeState(userId);
  return { granted: 0, alreadyClaimed: true, balance: state.balance };
}
