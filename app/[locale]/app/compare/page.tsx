import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CompareStudio } from '@/components/compare/compare-studio';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'studio.compare' });
  return { title: t('title'), description: t('subtitle') };
}

/** /app/compare — «قارن»: one idea on 2–4 models (flag `studio.compare`; shows "coming soon" while off). */
export default async function ComparePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <CompareStudio />;
}
