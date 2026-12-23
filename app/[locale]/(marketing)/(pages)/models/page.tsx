import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Section, SectionHeader } from '@/components/marketing/section';
import { ModelCard } from '@/components/marketing/model-card';
import { ModelsBrowser } from '@/components/marketing/models-browser';
import { models } from '@/lib/catalog/models';
import { modelPagesLive, liveSoon, liveHidden } from '@/lib/server/model-pages';

export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'models.meta' });
  return { title: t('title'), description: t('description'), alternates: alternatesFor(locale, '/models') };
}

export default async function ModelsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('models');
  const live = await modelPagesLive();
  // flag `models.pages`: live availability (off → coming soon, replaced old versions hidden); otherwise the code catalog
  const list = (live ? models.filter((m) => !liveHidden(live, m)).map((m) => ({ ...m, comingSoon: liveSoon(live, m) })) : [...models])
    .sort((a, b) => (live ? Number(!!a.comingSoon) - Number(!!b.comingSoon) : 0) || a.order - b.order);
  return (
    <Section className="pt-12 md:pt-16">
      <SectionHeader as="h1" eyebrow={t('eyebrow')} title={t('title')} subtitle={t('subtitle')} />
      <h2 className="sr-only">{t('gridTitle')}</h2>
      <ModelsBrowser cards={list.map((m, i) => ({ slug: m.slug, kind: m.kind, node: <ModelCard model={m} priority={i < 4} perUnit={live?.table.modelBase[m.slug]?.perUnit} /> }))} />
      <p className="mt-8 t-caption text-text-muted">{t('comingSoonNote')}</p>
    </Section>
  );
}
