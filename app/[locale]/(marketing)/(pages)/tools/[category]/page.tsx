import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Section, SectionHeader } from '@/components/marketing/section';
import { TOOL_CATEGORIES, ToolCategoryNav, ToolGrid } from '@/components/marketing/tools-directory';
import type { ToolCategory } from '@/lib/types';
import { toolPrices } from '@/lib/server/display-prices';
import { hiddenTools } from '@/lib/server/ready';

const isCategory = (c: string): c is ToolCategory => (TOOL_CATEGORIES as string[]).includes(c);

export const dynamicParams = false;
/** prices come from the live price table: re-read every 5 minutes */
export const revalidate = 300;

export function generateStaticParams() {
  return TOOL_CATEGORIES.map((category) => ({ category }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; category: string }> }): Promise<Metadata> {
  const { locale, category } = await params;
  if (!isCategory(category)) return {};
  const t = await getTranslations({ locale, namespace: 'tools' });
  const cat = t(`cat.${category}`);
  return {
    title: t('meta.categoryTitle', { category: cat }),
    description: t('meta.categoryDescription', { category: cat }),
    alternates: alternatesFor(locale, `/tools/${category}`),
  };
}

export default async function ToolCategoryPage({ params }: { params: Promise<{ locale: string; category: string }> }) {
  const { locale, category } = await params;
  if (!isCategory(category)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations('tools');
  const cat = t(`cat.${category}`);
  const [prices, hidden] = await Promise.all([toolPrices(), hiddenTools()]);
  return (
    <Section className="pt-12 md:pt-16">
      <SectionHeader as="h1" eyebrow={t('eyebrow')} title={t('meta.categoryTitle', { category: cat })} subtitle={t(`catIntro.${category}`)} className="md:mb-8" />
      <ToolCategoryNav active={category} hidden={hidden} />
      <ToolGrid category={category} prices={prices} hidden={hidden} />
      <p className="mt-12 t-caption text-text-muted">{t('costNote')}</p>
    </Section>
  );
}
