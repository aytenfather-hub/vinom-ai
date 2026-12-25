import { faqJsonLd, jsonLdHtml, softwareApplicationJsonLd } from '@/lib/seo/structured-data';
import { TRIAL_CREDITS } from '@/config/plans';
import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, Building2 } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Section, SectionHeader } from '@/components/marketing/section';
import { PlanCards } from '@/components/marketing/pricing/plan-cards';
import { ComparisonTable } from '@/components/marketing/pricing/comparison-table';
import { TopUpPacks } from '@/components/marketing/pricing/topup-packs';
import { Faq } from '@/components/marketing/faq';
import { Reveal } from '@/components/motion/reveal';
import { ModelPrices } from '@/components/marketing/pricing/model-prices';
import { cheapestRuns } from '@/lib/catalog/plan-estimate';
import { maintenanceModels } from '@/lib/server/gen/provider-health';
import { isRealData } from '@/lib/env';
import { demoLiveCatalog } from '@/lib/catalog/demo-live';
import { modelPagesLive } from '@/lib/server/model-pages';
import { llmsOn } from '@/lib/seo/llms';
import { hiddenPages, readyFlags } from '@/lib/server/ready';
import { featureOn } from '@/lib/server/gen/agents';
import { PLAN_SOON_FLAGS, boostNotReady, planLineSoon, staffOnlySection } from '@/config/availability';

/** the per-model price list (flag `models.pages`) reads live prices; refreshed every 5 minutes */
export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pricing.meta' });
  return { title: t('title'), description: t('description', { n: TRIAL_CREDITS }), alternates: alternatesFor(locale, '/pricing') };
}

export default async function PricingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pricing');
  const faq = t.raw('faq.items') as { q: string; a: string }[];
  const live = await modelPagesLive();
  // «up to ≈ N videos / images» per plan, from the cheapest model open now (paused models left out)
  const estimate = live
    ? cheapestRuns(live, await maintenanceModels().catch(() => new Set<string>()))
    : !isRealData() ? cheapestRuns(demoLiveCatalog()) : undefined; // demo: the code's own price table
  const agentLink = await llmsOn();
  // can people buy? (the `payments.live` switch) so the first HTML shows the buttons or the honest closed note
  const paymentsOpen = await featureOn('payments.live').catch(() => false);
  // promise only what customers can use now: staff-only studios and the API (until ready.developers) stay out of the table
  const flags = await readyFlags();
  // plan lines for things not built yet stay on the table with 🔒 «coming soon» (team seats, priority support)
  const soonRows = Object.keys(PLAN_SOON_FLAGS).filter((r) => planLineSoon(r, flags));
  const hideRows = [
    ...(staffOnlySection('/app/marketing') ? ['marketingStudio'] : []),
    ...(staffOnlySection('/app/film') ? ['filmStudio'] : []),
    ...((await hiddenPages()).includes('/developers') ? ['apiAccess'] : []),
    ...(boostNotReady(flags) ? ['boostSpeed'] : []),
  ];
  return (
    <>
      <Section className="pb-10 pt-12 md:pb-12 md:pt-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml([softwareApplicationJsonLd(locale), faqJsonLd(faq)]) }} />
        <SectionHeader as="h1" eyebrow={t('eyebrow')} title={t('title')} subtitle={t('subtitle')} align="center" />
        <PlanCards serverOpen={paymentsOpen} estimate={estimate} />
        <p className="mt-6 text-center t-caption text-text-muted" data-testid="price-tax-note">{t('taxNote')}</p>
        <p className="mx-auto mt-2 max-w-2xl text-center t-caption text-text-muted" data-testid="price-renewal-note">{t('renewalNote')}</p>
        {agentLink ? (
          <p className="mt-2 text-center t-caption text-text-muted" data-testid="price-agent-link">
            {t.rich('agentLink', { link: (c) => <a href="/pricing.md" type="text/markdown" className="underline underline-offset-4 hover:text-text">{c}</a> })}
          </p>
        ) : null}
      </Section>

      <Section labelledBy="compare-title" className="py-12 md:py-16">
        <SectionHeader id="compare-title" title={t('compare.title')} subtitle={t('compare.subtitle')} />
        <ComparisonTable hide={hideRows} soon={soonRows} />
      </Section>

      <Section labelledBy="topup-title" className="py-12 md:py-16">
        <SectionHeader id="topup-title" title={t('topup.title')} subtitle={t('topup.subtitle')} />
        <Reveal><TopUpPacks serverOpen={paymentsOpen} /></Reveal>
        <p className="mt-4 text-center t-caption text-text-muted">{t('taxNote')}</p>
      </Section>

      <Section labelledBy="billing-faq-title" className="max-w-4xl py-12 md:py-16">
        <SectionHeader id="billing-faq-title" title={t('faq.title')} align="center" />
        <Faq items={faq} idPrefix="billing-faq" />
      </Section>

      <Section className="pt-4">
        <div className="flex flex-col items-start gap-4 rounded-lg border border-line bg-surface-1 p-6 md:flex-row md:items-center md:justify-between md:p-8">
          <div className="flex items-start gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-md bg-surface-2"><Building2 className="size-5" aria-hidden /></span>
            <div className="flex flex-col gap-1">
              <h2 className="t-display-m">{t('enterprise.title')}</h2>
              <p className="t-body text-text-muted">{t('enterprise.body')}</p>
            </div>
          </div>
          <Button asChild variant="secondary" size="lg" className="shrink-0">
            <Link href="/enterprise">{t('enterprise.cta')}<ArrowRight className="rtl:-scale-x-100" /></Link>
          </Button>
        </div>
      </Section>
      {live ? (
        <Section labelledBy="model-prices-title" className="py-12 md:py-16">
          <SectionHeader id="model-prices-title" title={t('models.title')} subtitle={t('models.subtitle')} />
          <ModelPrices live={live} />
        </Section>
      ) : null}
    </>
  );
}
