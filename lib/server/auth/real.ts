import 'server-only';
import { grantDailyCredits } from './credits-real';
import { cache } from 'react';
import { unstable_rethrow } from 'next/navigation';
import type { User as AuthUser } from '@supabase/supabase-js';
import { NotConfiguredError } from '@/lib/env';
import { createUserClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/admin';
import type { Database } from '@/lib/supabase/types';
import { getPlan } from '@/config/plans';
import { userFlagKeys } from '@/lib/server/flags';
import { filmFlagsFor } from '@/lib/server/film-flags';
import { defaultPrefs } from '@/lib/server/seed';
import { currentAal, isMfaPending } from '@/lib/server/auth/mfa';
import type { Me, PlanId, Preferences, Profile, Subscription, User, Wallet } from '@/lib/types';
import { effectivePlanId, isGrantedPlan } from '@/lib/plan-grant';
import { ensureInternalMonthlyCredits } from '@/lib/server/billing/internal';

type ProfileRow = Database['public']['Tables']['profiles']['Row'];
type StoredPrefs = Partial<Omit<Preferences, 'userId'>> & { interests?: string[]; useCase?: string; onboarding?: { interests?: string[]; useCase?: string } };

/**
 * The signed-in Supabase user and their profile, once per request.
 * `auth.getUser()` asks Supabase Auth to validate the token (never trust the cookie alone).
 * `mfaPending`: the account has 2FA and this session has not entered a code yet. Such a session is
 * treated as signed out everywhere except the 2FA step of the login page (and the database refuses
 * it too: see private.mfa_ok()).
 */
export const getRealAuth = cache(async () => {
  try {
    const sb = await createUserClient();
    const { data, error } = await sb.auth.getUser();
    if (error || !data.user) return null;
    const aal = await currentAal(sb);
    const mfaPending = isMfaPending(data.user, aal);
    const { data: profile } = mfaPending ? { data: null } : await sb.from('profiles').select('*').eq('user_id', data.user.id).maybeSingle();
    return { sb, user: data.user, profile: profile ?? null, aal, mfaPending };
  } catch (e) {
    unstable_rethrow(e); // Next.js control flow (dynamic rendering, redirects) is not an auth failure
    if (!(e instanceof NotConfiguredError)) console.error('[auth] session lookup failed', e instanceof Error ? e.message : e);
    return null;
  }
});

export function toUser(u: AuthUser, p: ProfileRow): User {
  const providers = (u.identities ?? []).map((i) => i.provider).filter((x): x is 'google' | 'apple' => x === 'google' || x === 'apple');
  return {
    id: u.id,
    email: u.email ?? '',
    role: p.role,
    status: p.status === 'deleted' ? 'banned' : p.status,
    createdAt: u.created_at,
    lastSeenAt: u.last_sign_in_at ?? u.created_at,
    emailVerified: Boolean(u.email_confirmed_at),
    identities: [...new Set(providers)],
    twoFactorEnabled: (u.factors ?? []).some((f) => f.status === 'verified'),
  };
}

/** Real-mode equivalent of getSessionUser(): null when signed out, suspended or banned. */
export async function getRealSessionUser(): Promise<User | null> {
  const a = await getRealAuth();
  if (!a || a.mfaPending || !a.profile || a.profile.status !== 'active') return null;
  if (a.profile.deletion_requested_at) await cancelDeletion(a.profile);
  return toUser(a.user, a.profile);
}

/**
 * Requesting deletion signs the account out on every device, so any later full sign-in is the
 * owner coming back within the 30-day grace period: that cancels the deletion.
 */
async function cancelDeletion(p: ProfileRow) {
  try {
    const { error } = await createServiceClient().from('profiles').update({ deletion_requested_at: null }).eq('user_id', p.user_id);
    if (error) throw error;
    p.deletion_requested_at = null;
  } catch (e) {
    console.error('[auth] could not cancel account deletion', e instanceof Error ? e.message : e);
  }
}

const stored = (p: ProfileRow): StoredPrefs => (p.preferences && typeof p.preferences === 'object' && !Array.isArray(p.preferences) ? (p.preferences as StoredPrefs) : {});

export function toProfile(p: ProfileRow, counts: { followers: number; following: number; likes: number }): Profile {
  const s = stored(p);
  return {
    userId: p.user_id,
    username: p.username,
    displayName: p.display_name,
    avatarSeed: p.username,
    bio: p.bio,
    links: Array.isArray(p.links) ? (p.links as Profile['links']) : [],
    // the welcome questions save under preferences.onboarding; older rows may hold them at the top level
    interests: s.interests ?? s.onboarding?.interests ?? [],
    ...counts,
    onboarded: Boolean(p.onboarded_at),
    useCase: s.useCase ?? s.onboarding?.useCase,
    publicProfile: p.is_public,
  };
}

export function toPreferences(p: ProfileRow): Preferences {
  const locale = p.locale === 'ar' ? 'ar' : 'en';
  const base = defaultPrefs(p.user_id, locale);
  const s = stored(p);
  return {
    ...base,
    ...s,
    userId: p.user_id,
    locale,
    defaults: { ...base.defaults, ...(s.defaults ?? {}) },
    notifications: { ...base.notifications, ...(s.notifications ?? {}) },
  };
}

/** What a page needs to greet the viewer (both modes go through getViewerProfile in identity.ts). */
export async function getRealViewer() {
  const a = await getRealAuth();
  if (!a?.profile) return null;
  return { displayName: a.profile.display_name, username: a.profile.username, avatarSeed: a.profile.username, timeZone: toPreferences(a.profile).timeZone };
}

/** /api/me from the database, read under RLS as the user. */
export async function buildRealMe(user: User): Promise<Me | null> {
  const a = await getRealAuth();
  if (!a?.profile) return null;
  const { sb } = a;
  const id = user.id;

  // Free credits: the one-time trial (switch credits.trial_v1) or, with it off, the Free-plan daily grant.
  await grantDailyCredits(id);

  const [wallet, sub, unread, active, followers, following, likes] = await Promise.all([
    sb.from('wallets').select('*').eq('user_id', id).single(),
    sb.from('subscriptions').select('*').eq('user_id', id).single(),
    sb.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', id).eq('read', false),
    sb.from('generations').select('id', { count: 'exact', head: true }).eq('user_id', id).in('status', ['queued', 'running']),
    sb.from('follows').select('follower_id', { count: 'exact', head: true }).eq('followee_id', id),
    sb.from('follows').select('followee_id', { count: 'exact', head: true }).eq('follower_id', id),
    sb.from('generations').select('likes_count').eq('user_id', id).gt('likes_count', 0).limit(1000),
  ]);
  if (wallet.error || sub.error || !wallet.data || !sub.data) {
    console.error('[me] wallet/subscription missing', wallet.error?.message ?? sub.error?.message);
    return null;
  }
  // internal account (the owner's own): this month's plan credits, once per month, before the balance is read
  let walletRow = wallet.data;
  if (sub.data.internal && !sub.data.stripe_subscription_id && sub.data.plan_id !== 'free') {
    try {
      // re-read unless nothing was asked: parallel requests (page + header) race, and the one that loses the grant
      // (duplicate ref) must not answer with the balance it read before the other one granted
      if ((await ensureInternalMonthlyCredits(id, sub.data.plan_id as PlanId)) !== 'cached') {
        const fresh = await sb.from('wallets').select('*').eq('user_id', id).single();
        if (fresh.data) walletRow = fresh.data;
      }
    } catch (e) {
      console.error('[me] internal monthly credits', e instanceof Error ? e.message.slice(0, 120) : 'error');
    }
  }
  const w: Wallet = {
    userId: id,
    balance: walletRow.balance,
    held: walletRow.held,
    lifetimeSpent: walletRow.lifetime_spent,
    lastDailyGrant: walletRow.last_daily_grant ?? undefined,
    // a running free trial: the part of the balance that expires (never more than the balance itself)
    ...(walletRow.trial_balance > 0 && walletRow.trial_expires_at && Date.parse(walletRow.trial_expires_at) > Date.now()
      ? { trialBalance: Math.min(walletRow.trial_balance, walletRow.balance), trialExpiresAt: walletRow.trial_expires_at }
      : {}),
  };
  // an admin-given plan ends on its date (lib/plan-grant.ts); after that the account is on Free
  const planId = effectivePlanId(sub.data);
  const grantEnded = planId !== sub.data.plan_id;
  const s: Subscription = {
    id: sub.data.id,
    userId: id,
    planId,
    interval: sub.data.interval === 'year' ? 'yearly' : 'monthly',
    status: grantEnded ? 'active' : sub.data.status,
    currentPeriodEnd: grantEnded ? new Date(Date.now() + 100 * 365 * 864e5).toISOString() : sub.data.current_period_end,
    granted: !grantEnded && isGrantedPlan(sub.data),
    // internal account on its permanent plan (while it tests a Stripe plan, that plan is shown as usual)
    internal: (sub.data.internal && !sub.data.stripe_subscription_id) || undefined,
    cancelAtPeriodEnd: sub.data.cancel_at_period_end,
    createdAt: sub.data.created_at,
  };
  const likeTotal = (likes.data ?? []).reduce((n, r) => n + (r.likes_count ?? 0), 0);
  return {
    user,
    profile: toProfile(a.profile, { followers: followers.count ?? 0, following: following.count ?? 0, likes: likeTotal }),
    preferences: toPreferences(a.profile),
    wallet: w,
    subscription: s,
    plan: getPlan(s.planId),
    unreadNotifications: unread.count ?? 0,
    activeJobs: active.count ?? 0,
    promo: null,
    flags: await userFlagKeys(user.id).catch(() => []),
    filmFlags: await filmFlagsFor(user).catch(() => []),
  };
}
