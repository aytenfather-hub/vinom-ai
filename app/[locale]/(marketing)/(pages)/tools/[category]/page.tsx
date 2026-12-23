import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Section, SectionHeader } from '@/components/marketing/section';
import { TOOL_CATEGORIES, ToolCategoryNav, ToolGrid } from '@/components/marketing/tools-directory';
import type { ToolCategory } from '@/lib/types';
import { toolPrices } from '@/lib/server/display-prices';
import { hiddenTools } from '@/lib/server/ready';
import { flagOn } from '@/lib/server/admin-users';
import { VinomVoicesShowcase } from '@/components/audio/voice-library';
import { Link } from '@/i18n/navigation';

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
  const [prices, hidden, voicesOn] = await Promise.all([toolPrices(), hiddenTools(), category === 'audio' ? flagOn('voices.vinom').catch(() => false) : false]);
  return (
    <Section className="pt-12 md:pt-16">
      <SectionHeader as="h1" eyebrow={t('eyebrow')} title={t('meta.categoryTitle', { category: cat })} subtitle={t(`catIntro.${category}`)} className="md:mb-8" />
      <ToolCategoryNav active={category} hidden={hidden} />
      <ToolGrid category={category} prices={prices} hidden={hidden} />
      {voicesOn ? (
        <section className="mt-14" aria-labelledby="vinom-voices-title" id="voices">
          <h2 id="vinom-voices-title" className="t-display-m text-text">{t('voices.title')}</h2>
          <p className="mt-2 max-w-2xl t-body text-text-muted">{t('voices.subtitle')}</p>
          <div className="mt-6"><VinomVoicesShowcase /></div>
          <p className="mt-4 t-caption text-text-muted">{t('voices.note')}</p>
          <Link href="/app/audio" className="mt-5 inline-flex min-h-11 items-center rounded-md bg-ember px-5 font-bold text-on-ember hover:opacity-90" data-testid="voices-cta">{t('voices.cta')}</Link>
        </section>
      ) : null}
      <p className="mt-12 t-caption text-text-muted">{t('costNote')}</p>
    </Section>
  );
}
