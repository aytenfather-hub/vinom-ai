import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getSessionUser } from '@/lib/server/session';
import { VerifyEmail } from '@/components/auth/verify-email';
import { isRealData } from '@/lib/env';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth.meta' });
  return { title: t('verify'), description: t('verifyDesc'), robots: { index: false } };
}

export default async function VerifyEmailPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ email?: string | string[] }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await getSessionUser();
  const q = (await searchParams).email;
  const fromQuery = typeof q === 'string' && q.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(q) ? q : undefined;
  return <VerifyEmail email={user?.email ?? fromQuery} signedIn={!!user} real={isRealData()} />;
}
