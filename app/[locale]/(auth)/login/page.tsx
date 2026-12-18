import { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getSessionUser } from '@/lib/server/session';
import { LoginForm } from '@/components/auth/login-form';
import { safeNext } from '@/components/auth/schemas';
import { isRealData } from '@/lib/env';
import { getRealAuth } from '@/lib/server/auth/real';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth.meta' });
  return { title: t('login'), description: t('loginDesc'), robots: { index: false } };
}

export default async function LoginPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { next } = await searchParams;
  if (await getSessionUser()) redirect(safeNext(next, locale));
  // Signed in, two-factor on, no code yet (password step done here or a Google sign-in): ask for the code.
  const mfa = isRealData() ? Boolean((await getRealAuth())?.mfaPending) : false;
  return <Suspense><LoginForm mfa={mfa} /></Suspense>;
}
