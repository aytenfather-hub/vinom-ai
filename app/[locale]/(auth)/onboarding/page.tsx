import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getSessionUser } from '@/lib/server/session';
import { getDb } from '@/lib/server/db';
import { OnboardingFlow } from '@/components/auth/onboarding-flow';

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
  const prefix = locale === 'ar' ? '/ar' : '';
  const user = await getSessionUser();
  if (!user) redirect(`${prefix}/login?next=${encodeURIComponent(`${prefix}/onboarding${plan ? `?plan=${plan}` : ''}`)}`);
  const db = getDb();
  const profile = db.profiles.get(user.id);
  const wallet = db.wallets.get(user.id);
  const alreadyClaimed = db.ledger.some((l) => l.userId === user.id && l.ref === `welcome:${user.id}`);
  const name = (profile?.displayName || user.email.split('@')[0]).split(/[\s(]/)[0];
  return <OnboardingFlow name={name} initialBalance={wallet?.balance ?? 0} initialInterests={profile?.interests ?? []} alreadyClaimed={alreadyClaimed} plan={plan} />;
}
