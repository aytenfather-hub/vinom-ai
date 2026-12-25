import { pathPrefix } from '@/i18n/routing';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getSessionUser } from '@/lib/server/session';
import { getDb } from '@/lib/server/db';
import { TRIAL_CREDITS } from '@/config/plans';
import { OnboardingFlow } from '@/components/auth/onboarding-flow';
import { WelcomeFlow } from '@/components/auth/welcome-flow';
import { welcomeOn } from '@/lib/server/welcome-flag';
import { isRealData } from '@/lib/env';
import { getRealAuth } from '@/lib/server/auth/real';
import { grantDailyCredits, welcomeState } from '@/lib/server/auth/credits-real';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth.meta' });
  return { title: t('onboarding'), description: t('onboardingDesc'), robots: { index: false } };
}

/**
 * Signed-in only (server check). Welcome bonus is granted by POST /api/onboarding (idempotent).
 * With `onboarding.welcome_v2` on: the 8 welcome questions (POST /api/onboarding/welcome); off: the 3-step welcome.
 */
export default async function OnboardingPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ plan?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { plan } = await searchParams;
  const prefix = pathPrefix(locale);
  const user = await getSessionUser();
  if (!user) redirect(`${prefix}/login?next=${encodeURIComponent(`${prefix}/onboarding${plan ? `?plan=${plan}` : ''}`)}`);
  const v2 = await welcomeOn(user.id);
  if (isRealData()) {
    const a = await getRealAuth();
    await grantDailyCredits(user.id); // a new account has its free credits before anything else
    const state = await welcomeState(user.id);
    const prefs = a?.profile?.preferences;
    const saved = prefs && typeof prefs === 'object' && !Array.isArray(prefs) ? (prefs as { onboarding?: { interests?: string[] } }).onboarding : undefined;
    const display = (a?.profile?.display_name || user.email.split('@')[0]).split(/[\s(]/)[0];
    if (v2) return <WelcomeFlow name={display} username={a?.profile?.username ?? ''} initialBalance={state.balance} initialInterests={saved?.interests ?? []} />;
    // trial on: the page above already granted it (once); the last step shows it with its end date
    const trial = 'trialExpiresAt' in state ? { amount: TRIAL_CREDITS, expiresAt: state.trialExpiresAt ?? null } : null;
    return <OnboardingFlow name={display} initialBalance={state.balance} initialInterests={saved?.interests ?? []} alreadyClaimed={state.alreadyClaimed} giftBlocked={state.alreadyClaimed ? null : state.blocked} plan={plan} trial={trial} />;
  }
  const db = getDb();
  const profile = db.profiles.get(user.id);
  const wallet = db.wallets.get(user.id);
  const alreadyClaimed = db.ledger.some((l) => l.userId === user.id && l.ref === `welcome:${user.id}`);
  const name = (profile?.displayName || user.email.split('@')[0]).split(/[\s(]/)[0];
  if (v2) return <WelcomeFlow name={name} username={profile?.username ?? ''} initialBalance={wallet?.balance ?? 0} initialInterests={profile?.interests ?? []} />;
  const demoTrial = wallet?.trialExpiresAt ? { amount: TRIAL_CREDITS, expiresAt: wallet.trialExpiresAt } : null;
  return <OnboardingFlow name={name} initialBalance={wallet?.balance ?? 0} initialInterests={profile?.interests ?? []} alreadyClaimed={alreadyClaimed || !!demoTrial} plan={plan} trial={demoTrial} />;
}
