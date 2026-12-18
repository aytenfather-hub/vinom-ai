import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Section, SectionHeader } from '@/components/marketing/section';
import { TOOL_CATEGORIES, ToolCategoryNav, ToolCategorySection } from '@/components/marketing/tools-directory';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'tools.meta' });
  return { title: t('title'), description: t('description'), alternates: { canonical: locale === 'ar' ? '/ar/tools' : '/tools', languages: { en: '/tools', ar: '/ar/tools' } } };
}

export default async function ToolsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('tools');
  return (
    <Section className="pt-12 md:pt-16">
      <SectionHeader as="h1" eyebrow={t('eyebrow')} title={t('title')} subtitle={t('subtitle')} className="md:mb-8" />
      <ToolCategoryNav active="all" />
      <div className="flex flex-col gap-16 md:gap-20">
        {TOOL_CATEGORIES.map((c) => <ToolCategorySection key={c} category={c} />)}
      </div>
      <p className="mt-12 t-caption text-text-muted">{t('costNote')}</p>
    </Section>
  );
}
