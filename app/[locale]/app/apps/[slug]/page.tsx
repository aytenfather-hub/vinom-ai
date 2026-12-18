import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { AppRunner } from '@/components/apps/app-runner';
import { getApp } from '@/components/apps/catalog';
import { l10n } from '@/lib/utils';

type Props = { params: Promise<{ locale: string; slug: string }>; searchParams: Promise<{ src?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const app = getApp(slug);
  return app ? { title: l10n(app.name, locale), description: l10n(app.tagline, locale) } : {};
}

export default async function AppRunnerPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  if (!getApp(slug)) notFound();
  const sp = await searchParams;
  const raw = Array.isArray(sp.src) ? sp.src[0] : sp.src;
  const src = raw && raw.startsWith('/') && !raw.startsWith('//') ? raw.slice(0, 2048) : undefined;
  return <AppRunner key={slug} slug={slug} src={src} />;
}
