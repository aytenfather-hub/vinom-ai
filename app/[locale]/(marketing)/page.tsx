import { faqJsonLd, jsonLdHtml, softwareApplicationJsonLd } from '@/lib/seo/structured-data';
import { TRIAL_CREDITS } from '@/config/plans';
import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, PenLine, Share2 } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Spark } from '@/components/ui/spark';
import { HomeHero } from '@/components/marketing/hero';
import { Section, SectionHeader } from '@/components/marketing/section';
import { ModelCard } from '@/components/marketing/model-card';
import { Faq } from '@/components/marketing/faq';
import { Reveal } from '@/components/motion/reveal';
import { EmberField } from '@/components/motion/ember-field';
import { ScopedMessages } from '@/components/providers/scoped-messages';
import { DeferredGroup, DeferredSlot } from '@/components/motion/deferred-server';
import { homeBelowFold } from './home-more';
import { FIRST_MODELS } from './home-config';
import { activeModels } from '@/lib/catalog/models';
import { isRealData } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';
import { globalMessageOn, tryIdeaOn } from '@/lib/server/try-idea';
import { modelUnitPrices } from '@/lib/server/display-prices';
import { publicReviews, rewardState } from '@/lib/server/reviews';
import { REVIEW_PUBLIC_MAX, REVIEW_REWARD, REVIEW_REWARD_CAP } from '@/config/reviews';
import { ReviewCard } from '@/components/reviews/review-card';
import { ReviewButton } from '@/components/reviews/review-button';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'home.meta' });
  const global = await globalMessageOn();
  return {
    title: { absolute: `VINOM AI — ${global ? t('titleGlobal') : t('title')}` },
    description: global ? t('descriptionGlobal', { models: activeModels().length }) : t('description'),
    alternates: alternatesFor(locale, '/'),
  };
}

const STEP_ICONS = [PenLine, Spark, Share2];

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('home');
  const models = activeModels().sort((a, b) => a.order - b.order);
  const unit = await modelUnitPrices();
  const steps = t.raw('how.steps') as { title: string; body: string }[];
  const faq = t.raw('faq.items') as { q: string; a: string }[];
  // read on the server so the wall is in the first HTML (its tiles are found at once, not after the catalog call)
  const heroWall = isRealData() ? await featureOn('ui.hero_wall').catch(() => false) : false;
  const tryIdea = await tryIdeaOn();
  const globalMsg = await globalMessageOn();
  // real reviews only (approved + consent); if the database is unreachable the invitation shows, never old quotes
  const tr = await getTranslations('reviews');
  const [reviews, reward] = await Promise.all([
    publicReviews(REVIEW_PUBLIC_MAX).catch(() => ({ items: [], total: 0 })),
    rewardState().catch(() => ({ open: false, on: false, given: 0, cap: REVIEW_REWARD_CAP, amount: REVIEW_REWARD })),
  ]);

  return (
    <ScopedMessages group="home">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml([softwareApplicationJsonLd(locale), faqJsonLd(faq)]) }} />
    <DeferredGroup load={homeBelowFold.bind(null, locale)}>
      <HomeHero heroWall={heroWall} globalModels={globalMsg ? models.length : undefined} />

      {/* Models strip */}
      <Section labelledBy="models-title" className="pt-10 md:pt-16">
        <SectionHeader
          id="models-title"
          eyebrow={t('models.eyebrow')}
          title={t('models.title')}
          subtitle={t('models.subtitle')}
          action={<Button asChild variant="secondary"><Link href="/models">{t('models.all')}<ArrowRight className="rtl:-scale-x-100" /></Link></Button>}
        />
        <Reveal className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-4 md:-mx-6 md:scroll-px-6 md:px-6" stagger={0.05}>
          {models.slice(0, FIRST_MODELS).map((m) => (
            <div key={m.slug} className="w-[260px] shrink-0 snap-start md:w-[300px]">
              <ModelCard model={m} perUnit={unit[m.slug]} />
            </div>
          ))}
          {/* the rest of the row is off-screen sideways: fetched from the server after the page settles (not in the first HTML) */}
          <DeferredSlot name="models" />
        </Reveal>
      </Section>

      {/* Top tools */}
      <Section labelledBy="tools-title" className="cv-auto">
        <SectionHeader
          id="tools-title"
          eyebrow={t('tools.eyebrow')}
          title={t('tools.title')}
          subtitle={t('tools.subtitle')}
          action={<Button asChild variant="secondary"><Link href="/tools">{t('tools.all')}<ArrowRight className="rtl:-scale-x-100" /></Link></Button>}
        />
        <Reveal className="grid grid-cols-1 gap-4 xs:grid-cols-2 lg:grid-cols-4">
          <DeferredSlot name="tools" className="col-span-full min-h-[44rem] xs:min-h-[36rem] lg:min-h-[22rem]" />
        </Reveal>
      </Section>

      {/* Community gallery */}
      <Section labelledBy="community-title" className="cv-auto">
        <SectionHeader
          id="community-title"
          eyebrow={t('community.eyebrow')}
          title={t('community.title')}
          subtitle={tryIdea ? t('community.subtitleReal') : t('community.subtitle')}
          action={<Button asChild variant="secondary"><Link href="/explore">{t('community.cta')}<ArrowRight className="rtl:-scale-x-100" /></Link></Button>}
        />
        <Reveal stagger={0.04} y={20}>
          <DeferredSlot name="community" className="min-h-[41rem] md:min-h-[53rem] lg:min-h-[65rem]" />
        </Reveal>
      </Section>

      {/* How it works */}
      <Section labelledBy="how-title" className="cv-auto">
        <SectionHeader id="how-title" eyebrow={t('how.eyebrow')} title={t('how.title')} align="center" />
        <Reveal as="ul" className="relative grid gap-4 md:grid-cols-3">
          {steps.map((s, i) => {
            const I = STEP_ICONS[i] ?? PenLine;
            return (
              <li key={i} className="relative flex flex-col gap-4 rounded-lg border border-line bg-surface-1 p-6">
                <div className="flex items-center justify-between">
                  <span className="grid size-11 place-items-center rounded-md bg-surface-2 text-text"><I className="size-5" /></span>
                  <span className="font-mono text-[40px] font-semibold leading-none text-surface-3 before:content-[attr(data-n)]" dir="ltr" aria-hidden data-n={`0${i + 1}`} />
                </div>
                <h3 className="t-display-m">{s.title}</h3>
                <p className="t-body text-text-muted">{s.body}</p>
              </li>
            );
          })}
        </Reveal>
      </Section>

      {/* Short pricing */}
      <Section labelledBy="pricing-title" className="cv-auto">
        <SectionHeader
          id="pricing-title"
          eyebrow={t('pricing.eyebrow')}
          title={t('pricing.title')}
          subtitle={t('pricing.subtitle', { n: TRIAL_CREDITS })}
          action={<Button asChild variant="secondary"><Link href="/pricing">{t('pricing.cta')}<ArrowRight className="rtl:-scale-x-100" /></Link></Button>}
        />
        <Reveal><DeferredSlot name="pricing" className="min-h-[36rem] md:min-h-[30rem]" /></Reveal>
      </Section>

      {/* Reviews: only real, approved, consented reviews; until there are some, an invitation to write the first */}
      <Section labelledBy="testimonials-title" className="cv-auto">
        <SectionHeader
          id="testimonials-title"
          eyebrow={t('testimonials.eyebrow')}
          title={t('testimonials.title')}
          subtitle={reviews.items.length ? tr('section.subtitle') : undefined}
          action={reviews.total > REVIEW_PUBLIC_MAX ? <Button asChild variant="secondary"><Link href="/reviews" data-testid="reviews-view-all">{tr('section.viewAll')}<ArrowRight className="rtl:-scale-x-100" /></Link></Button> : undefined}
        />
        {reviews.items.length ? (
          <>
            <ul className="columns-1 gap-4 md:columns-2 lg:columns-3 [&>*]:mb-4" data-testid="reviews-list">
              {reviews.items.map((r) => <li key={r.id} className="break-inside-avoid"><ReviewCard review={r} starsLabel={tr('section.stars', { n: r.stars })} /></li>)}
            </ul>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <ReviewButton label={tr('section.add')} rewardOpen={reward.open} rewardAmount={reward.amount} variant="secondary" />
              {reward.open ? <p className="t-caption text-text-muted">{tr('section.inviteReward', { n: reward.amount })} {tr('section.rewardNote', { cap: reward.cap })}</p> : null}
            </div>
          </>
        ) : (
          <div className="relative isolate flex flex-col items-center gap-4 overflow-hidden rounded-lg border border-line bg-surface-1 px-6 py-12 text-center md:py-16" data-testid="reviews-invite">
            <p className="max-w-2xl text-balance t-display-m text-text">{reward.open ? tr('section.inviteReward', { n: reward.amount }) : tr('section.invite')}</p>
            <p className="max-w-lg t-body text-text-muted">{tr('section.inviteBody')}</p>
            <ReviewButton label={tr('section.add')} rewardOpen={reward.open} rewardAmount={reward.amount} />
            {reward.open ? <p className="max-w-md t-caption text-text-muted">{tr('section.rewardNote', { cap: reward.cap })}</p> : null}
          </div>
        )}
      </Section>

      {/* FAQ */}
      <Section labelledBy="faq-title" className="cv-auto max-w-4xl">
        <SectionHeader id="faq-title" eyebrow={t('faq.eyebrow')} title={t('faq.title')} align="center" />
        <Faq items={faq} idPrefix="home-faq" />
      </Section>

      {/* Infinite marquee */}
      <div className="border-y border-line py-6 md:py-8" aria-hidden>
        <DeferredSlot name="marquee" className="h-10 md:h-12" />
      </div>

      {/* CTA */}
      <Section labelledBy="cta-title" className="pb-0 md:pb-0">
        <div className="relative isolate overflow-hidden rounded-lg border border-line bg-surface-1 px-6 py-16 text-center md:py-24">
          <EmberField count={90} />
          <div className="relative flex flex-col items-center gap-5">
            <h2 id="cta-title" className="t-display-l max-w-3xl text-balance">{t('cta.title')}</h2>
            <p className="max-w-lg t-body-l text-text-muted">{t('cta.subtitle', { n: TRIAL_CREDITS })}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button asChild variant="primary" size="xl" data-testid="home-cta-start"><Link href="/signup">{t('cta.primary')}</Link></Button>
              <Button asChild variant="secondary" size="xl"><Link href="/explore">{t('cta.secondary')}</Link></Button>
            </div>
          </div>
        </div>
      </Section>
    </DeferredGroup>
    </ScopedMessages>
  );
}
