import 'server-only';
import { NotConfiguredError } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import { WELCOME_BONUS } from '@/components/auth/onboarding-options';
import { TRIAL_CREDITS, TRIAL_DAYS } from '@/config/plans';
import { isDisposableEmail } from '@/lib/disposable-email';
import { flagOn } from '@/lib/server/admin-users';
import { signupFlagged } from './signup-guard';

/** The free-trial switch (feature_flags 'credits.trial_v1'). Off: the old 10-a-day grant and the 10 welcome gift. */
export const TRIAL_FLAG = 'credits.trial_v1';
export async function trialOn(): Promise<boolean> {
  try {
    return await flagOn(TRIAL_FLAG);
  } catch {
    return false;
  }
}

/** Trial accounts one network or browser may open in 30 days (the database counts them). */
export const TRIAL_PEERS_PER_MONTH = 2;

export type TrialBlock = 'email_unconfirmed' | 'signup_limit' | 'disposable_email' | 'email_used' | 'network_limit' | 'gift_taken' | 'not_free';
export type TrialResult = { granted: number; alreadyClaimed: boolean; blocked?: TrialBlock };

const TRIAL_ERRORS: Record<string, TrialBlock> = {
  trial_not_free: 'not_free',
  trial_gift_taken: 'gift_taken',
  trial_email_used: 'email_used',
  trial_network_limit: 'network_limit',
};

/**
 * The one-time free trial: TRIAL_CREDITS after the email is confirmed, expiring after TRIAL_DAYS. Safe to call on
 * every sign-in and page load: the database grants it at most once per account and once per person (normalised
 * email), refuses paid plans and accounts that already got the old welcome gift, and caps trial accounts per
 * network/browser. Temporary-email addresses and accounts flagged by the sign-up guard get none.
 */
/** Answers that won't change soon (paid plan, gift already taken, email used…): /api/me runs this on every load, so keep them an hour. */
const SETTLED_MS = 60 * 60 * 1000;
const settled = new Map<string, { at: number; result: TrialResult }>();

export async function ensureTrialCredits(userId: string): Promise<TrialResult> {
  const memo = settled.get(userId);
  if (memo && Date.now() - memo.at < SETTLED_MS) return memo.result;
  const result = await trialOnce(userId);
  if (result.alreadyClaimed || (result.blocked && result.blocked !== 'email_unconfirmed')) {
    if (settled.size > 5000) settled.clear();
    settled.set(userId, { at: Date.now(), result: { ...result, granted: 0 } });
  }
  return result;
}

async function trialOnce(userId: string): Promise<TrialResult> {
  const db = createServiceClient();
  const { count, error: cErr } = await db.from('credit_trials').select('user_id', { count: 'exact', head: true }).eq('user_id', userId);
  if (cErr) throw cErr;
  if ((count ?? 0) > 0) return { granted: 0, alreadyClaimed: true };
  const { data: u, error: uErr } = await db.auth.admin.getUserById(userId);
  if (uErr) throw uErr;
  const email = u.user?.email ?? '';
  if (!u.user?.email_confirmed_at || !email) return { granted: 0, alreadyClaimed: false, blocked: 'email_unconfirmed' };
  if (isDisposableEmail(email)) return { granted: 0, alreadyClaimed: false, blocked: 'disposable_email' };
  if (await signupFlagged(userId)) return { granted: 0, alreadyClaimed: false, blocked: 'signup_limit' };
  const { data, error } = await db.rpc('grant_trial_credits', { p_user: userId, p_email: email, p_amount: TRIAL_CREDITS, p_days: TRIAL_DAYS, p_peer_limit: TRIAL_PEERS_PER_MONTH });
  if (!error) return { granted: data ?? 0, alreadyClaimed: (data ?? 0) === 0 };
  if (error.code === '23505') return { granted: 0, alreadyClaimed: true }; // two requests at once: the other one granted it
  const block = TRIAL_ERRORS[error.message];
  if (!block) throw error;
  if (block === 'network_limit') {
    await db.rpc('raise_admin_alert', {
      p_kind: 'trial_network_limit', p_severity: 'info', p_title: 'Free trial refused: too many trial accounts from one network or device',
      p_details: { user: userId.slice(0, 8) }, p_dedupe: `trial_limit:${userId}`,
    }).then(() => undefined, () => undefined);
  }
  return { granted: 0, alreadyClaimed: false, blocked: block };
}

/**
 * Free credits on sign-in. With the trial switch on (credits.trial_v1): the one-time free trial (ensureTrialCredits),
 * and no daily grant. With it off: Free-plan daily credits, at most once per UTC day (the database decides).
 * Called on every sign-in (email link, password, Google, 2FA code), when the app loads (/api/me)
 * and on the onboarding page, so a brand-new account has its credits before it does anything.
 * Never throws: a failed grant must not block signing in. Returns the credits granted now.
 */
export async function grantDailyCredits(userId: string): Promise<number> {
  try {
    if (await trialOn()) return (await ensureTrialCredits(userId)).granted;
    const { data, error } = await createServiceClient().rpc('grant_daily_credits', { p_user: userId });
    if (error) throw error;
    return data ?? 0;
  } catch (e) {
    if (!(e instanceof NotConfiguredError)) console.error('[credits] daily grant failed', e instanceof Error ? e.message : e);
    return 0;
  }
}

const welcomeRef = (userId: string) => `welcome:${userId}`;

export type GiftBlock = 'email_unconfirmed' | 'signup_limit';

/** Why this account cannot get the welcome gift (null = it can): the email must be confirmed and the account must not be flagged by the sign-up guard. */
export async function welcomeBlock(userId: string): Promise<GiftBlock | null> {
  const { data, error } = await createServiceClient().auth.admin.getUserById(userId);
  if (error) throw error;
  if (!data.user?.email_confirmed_at) return 'email_unconfirmed';
  if (await signupFlagged(userId)) return 'signup_limit';
  return null;
}

/** Balance, whether the one-time welcome gift (or, with the trial switch on, the trial) was already received, and why it is unavailable (if it is). */
export async function welcomeState(userId: string) {
  const db = createServiceClient();
  if (await trialOn()) {
    const [wallet, trial, gift] = await Promise.all([
      db.from('wallets').select('balance, trial_balance, trial_expires_at').eq('user_id', userId).single(),
      db.from('credit_trials').select('user_id', { count: 'exact', head: true }).eq('user_id', userId),
      db.from('credit_ledger').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('kind', 'bonus').eq('ref', welcomeRef(userId)),
    ]);
    if (wallet.error) throw wallet.error;
    const received = (trial.count ?? 0) > 0 || (gift.count ?? 0) > 0;
    // not received: say why exactly (same email used before, network limit, …), not a generic "already received"
    const blocked: TrialBlock | GiftBlock | null = received ? null : ((await ensureTrialCredits(userId)).blocked ?? (await welcomeBlock(userId)));
    return { balance: wallet.data.balance, alreadyClaimed: received, blocked, trialExpiresAt: wallet.data.trial_expires_at as string | null };
  }
  const [wallet, claimed, blocked] = await Promise.all([
    db.from('wallets').select('balance').eq('user_id', userId).single(),
    db.from('credit_ledger').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('kind', 'bonus').eq('ref', welcomeRef(userId)),
    welcomeBlock(userId),
  ]);
  if (wallet.error) throw wallet.error;
  if (claimed.error) throw claimed.error;
  return { balance: wallet.data.balance, alreadyClaimed: (claimed.count ?? 0) > 0, blocked };
}

/**
 * The one-time welcome gift. The amount is fixed here on the server; the database allows one
 * 'bonus' ledger row per ref (unique index), and grant_credits runs in one transaction, so two
 * clicks or two tabs can never grant it twice: the second attempt changes nothing.
 */
export async function claimWelcomeBonus(userId: string): Promise<{ granted: number; alreadyClaimed: boolean; balance: number; blocked?: GiftBlock | TrialBlock }> {
  const db = createServiceClient();
  if (await trialOn()) {
    // the welcome gift is part of the trial now: claiming it means claiming the trial (granted at most once)
    const r = await ensureTrialCredits(userId);
    const { data: w, error: wErr } = await db.from('wallets').select('balance').eq('user_id', userId).single();
    if (wErr) throw wErr;
    const quiet = r.blocked === 'gift_taken' || r.blocked === 'not_free'; // nothing to explain: they already have theirs
    return { granted: r.granted, alreadyClaimed: r.alreadyClaimed || quiet, balance: w.balance, blocked: quiet ? undefined : r.blocked };
  }
  const blocked = await welcomeBlock(userId);
  if (blocked) {
    const state = await welcomeState(userId);
    return { granted: 0, alreadyClaimed: state.alreadyClaimed, balance: state.balance, blocked };
  }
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
