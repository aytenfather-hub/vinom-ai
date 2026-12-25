import { pathPrefix } from '@/i18n/routing';
import { TRIAL_CREDITS } from '@/config/plans';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getSessionUser } from '@/lib/server/session';
import { SignupForm } from '@/components/auth/signup-form';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth.meta' });
  return { title: t('signup'), description: t('signupDesc', { n: TRIAL_CREDITS }) };
}

export default async function SignupPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (await getSessionUser()) redirect(`${pathPrefix(locale)}/app`);
  return <Suspense><SignupForm /></Suspense>;
}
