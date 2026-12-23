import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Section, SectionHeader } from '@/components/marketing/section';
import { ProductAdFeature } from '@/components/apps/product-ad-feature';
import { isRealData } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';
import { TOOL_CATEGORIES, ToolCategoryNav, ToolCategorySection } from '@/components/marketing/tools-directory';
import { toolPrices } from '@/lib/server/display-prices';
import { hiddenTools } from '@/lib/server/ready';

/** prices come from the live price table: re-read every 5 minutes */
export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'tools.meta' });
  return { title: t('title'), description: t('description'), alternates: alternatesFor(locale, '/tools') };
}

export default async function ToolsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('tools');
  const [prices, hidden] = await Promise.all([toolPrices(), hiddenTools()]);
  const showAd = isRealData() ? await featureOn('apps.product_ad').catch(() => false) : false;
  return (
    <Section className="pt-12 md:pt-16">
      <SectionHeader as="h1" eyebrow={t('eyebrow')} title={t('title')} subtitle={t('subtitle')} className="md:mb-8" />
      <ToolCategoryNav active="all" hidden={hidden} />
      {showAd ? <ProductAdFeature className="mb-16" /> : null}
      <div className="flex flex-col gap-16 md:gap-20">
        {TOOL_CATEGORIES.map((c) => <ToolCategorySection key={c} category={c} prices={prices} hidden={hidden} />)}
      </div>
      <p className="mt-12 t-caption text-text-muted">{t('costNote')}</p>
    </Section>
  );
}
