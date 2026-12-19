import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BrandStudio } from '@/components/brand/brand-studio';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'brand' });
  return { title: t('title'), description: t('subtitle') };
}

/** /app/brand — brand identity studio (flag `studio.brand`; "coming soon" while off). */
export default async function BrandPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <BrandStudio />;
}
