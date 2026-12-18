import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Section, SectionHeader } from '@/components/marketing/section';
import { ModelCard } from '@/components/marketing/model-card';
import { ModelsBrowser } from '@/components/marketing/models-browser';
import { models } from '@/lib/catalog/models';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'models.meta' });
  return { title: t('title'), description: t('description'), alternates: { canonical: locale === 'ar' ? '/ar/models' : '/models', languages: { en: '/models', ar: '/ar/models' } } };
}

export default async function ModelsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('models');
  const list = [...models].sort((a, b) => a.order - b.order);
  return (
    <Section className="pt-12 md:pt-16">
      <SectionHeader as="h1" eyebrow={t('eyebrow')} title={t('title')} subtitle={t('subtitle')} />
      <ModelsBrowser cards={list.map((m, i) => ({ slug: m.slug, kind: m.kind, node: <ModelCard model={m} priority={i < 4} /> }))} />
      <p className="mt-8 t-caption text-text-muted">{t('comingSoonNote')}</p>
    </Section>
  );
}
