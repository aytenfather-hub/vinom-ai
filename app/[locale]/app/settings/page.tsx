import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';
import { SettingsIndex } from '@/components/settings/settings-shell';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'settings' });
  return { title: t('title') };
}

/** /app/settings → /app/settings/profile on desktop; phones get the section index list first. */
export default async function SettingsIndexPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const h = await headers();
  const mobile = h.get('sec-ch-ua-mobile') === '?1' || /Mobi|Android|iPhone|iPod/i.test(h.get('user-agent') ?? '');
  if (!mobile) redirect({ href: '/app/settings/profile', locale });
  return <SettingsIndex />;
}
