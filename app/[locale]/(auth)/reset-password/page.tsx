import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ResetForm } from '@/components/auth/reset-form';
import { isRealData } from '@/lib/env';
import { getRealAuth } from '@/lib/server/auth/real';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth.meta' });
  return { title: t('reset'), description: t('resetDesc'), robots: { index: false } };
}

export default async function ResetPasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  // Real mode: the reset link signed the user into a recovery session; the API re-checks it on submit.
  // A 2FA account enters its code first: Supabase only changes the password of an aal2 session.
  const a = isRealData() ? await getRealAuth() : null;
  const session = isRealData() ? { ok: Boolean(a), mfa: Boolean(a?.mfaPending) } : undefined;
  return <Suspense><ResetForm session={session} /></Suspense>;
}
