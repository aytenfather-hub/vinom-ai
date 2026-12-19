import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { FontLibrary } from '@/components/fonts/font-library';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'fonts' });
  return { title: t('title'), description: t('subtitle') };
}

/** /app/fonts — font library (flag `fonts.library`; "coming soon" while off). */
export default async function FontsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <FontLibrary />;
}
