import { pathPrefix } from '@/i18n/routing';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getSessionUser } from '@/lib/server/session';
import { getDb } from '@/lib/server/db';
import { OnboardingFlow } from '@/components/auth/onboarding-flow';
import { isRealData } from '@/lib/env';
import { getRealAuth } from '@/lib/server/auth/real';
import { grantDailyCredits, welcomeState } from '@/lib/server/auth/credits-real';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth.meta' });
  return { title: t('onboarding'), description: t('onboardingDesc'), robots: { index: false } };
}

/** Signed-in only (server check). Welcome bonus is granted by POST /api/onboarding (idempotent). */
export default async function OnboardingPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ plan?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { plan } = await searchParams;
  const prefix = pathPrefix(locale);
  const user = await getSessionUser();
  if (!user) redirect(`${prefix}/login?next=${encodeURIComponent(`${prefix}/onboarding${plan ? `?plan=${plan}` : ''}`)}`);
  if (isRealData()) {
    const a = await getRealAuth();
    await grantDailyCredits(user.id); // a new account has its free credits before anything else
    const state = await welcomeState(user.id);
    const prefs = a?.profile?.preferences;
    const saved = prefs && typeof prefs === 'object' && !Array.isArray(prefs) ? (prefs as { onboarding?: { interests?: string[] } }).onboarding : undefined;
    const display = (a?.profile?.display_name || user.email.split('@')[0]).split(/[\s(]/)[0];
    return <OnboardingFlow name={display} initialBalance={state.balance} initialInterests={saved?.interests ?? []} alreadyClaimed={state.alreadyClaimed} giftBlocked={state.alreadyClaimed ? null : state.blocked} plan={plan} />;
  }
  const db = getDb();
  const profile = db.profiles.get(user.id);
  const wallet = db.wallets.get(user.id);
  const alreadyClaimed = db.ledger.some((l) => l.userId === user.id && l.ref === `welcome:${user.id}`);
  const name = (profile?.displayName || user.email.split('@')[0]).split(/[\s(]/)[0];
  return <OnboardingFlow name={name} initialBalance={wallet?.balance ?? 0} initialInterests={profile?.interests ?? []} alreadyClaimed={alreadyClaimed} plan={plan} />;
}
