import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, PenLine, Share2, Quote } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { DemoTag } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { Spark } from '@/components/ui/spark';
import { HomeHero } from '@/components/marketing/hero';
import { Section, SectionHeader } from '@/components/marketing/section';
import { ModelCard } from '@/components/marketing/model-card';
import { ToolCard } from '@/components/marketing/tool-card';
import { CommunityMasonry } from '@/components/marketing/community-masonry';
import { PricingTeaser } from '@/components/marketing/pricing-teaser';
import { Faq } from '@/components/marketing/faq';
import { Reveal } from '@/components/motion/reveal';
import { Marquee } from '@/components/motion/marquee';
import { EmberField } from '@/components/motion/ember-field';
import { AfterIdle } from '@/components/motion/after-idle';

/** model cards sent in the first HTML: more than a wide screen shows at once */
const FIRST_MODELS = 6;
import { activeModels } from '@/lib/catalog/models';
import { getTool } from '@/lib/catalog/tools';
import { isRealData } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'home.meta' });
  return { title: { absolute: `VINOM AI — ${t('title')}` }, description: t('description'), alternates: alternatesFor(locale, '/') };
}

const TOP_TOOLS = ['create-video', 'create-image', 'image-to-video', 'ad-video', 'lip-sync', 'edit-image', 'tts', 'upscale-video'];
const STEP_ICONS = [PenLine, Spark, Share2];

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('home');
  const models = activeModels().sort((a, b) => a.order - b.order);
  const tools = TOP_TOOLS.map((s) => getTool(s)!).filter(Boolean);
  const steps = t.raw('how.steps') as { title: string; body: string }[];
  const testimonials = t.raw('testimonials.items') as { quote: string; name: string; role: string }[];
  const faq = t.raw('faq.items') as { q: string; a: string }[];
  // read on the server so the wall is in the first HTML (its tiles are found at once, not after the catalog call)
  const heroWall = isRealData() ? await featureOn('ui.hero_wall').catch(() => false) : false;
  const marquee = t.raw('marquee') as string[];

  return (
    <>
      <HomeHero heroWall={heroWall} />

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
              <ModelCard model={m} />
            </div>
          ))}
          {/* the rest of the row is off-screen sideways: it joins right after the page settles (lighter first load) */}
          <AfterIdle>
            {models.slice(FIRST_MODELS).map((m) => (
              <div key={m.slug} className="w-[260px] shrink-0 snap-start md:w-[300px]">
                <ModelCard model={m} />
              </div>
            ))}
          </AfterIdle>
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
          {tools.map((tool) => <ToolCard key={tool.slug} tool={tool} compact />)}
        </Reveal>
      </Section>

      {/* Community gallery */}
      <Section labelledBy="community-title" className="cv-auto">
        <SectionHeader
          id="community-title"
          eyebrow={t('community.eyebrow')}
          title={t('community.title')}
          subtitle={t('community.subtitle')}
          action={<Button asChild variant="secondary"><Link href="/explore">{t('community.cta')}<ArrowRight className="rtl:-scale-x-100" /></Link></Button>}
        />
        <Reveal stagger={0.04} y={20}>
          <CommunityMasonry />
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
          subtitle={t('pricing.subtitle')}
          action={<Button asChild variant="secondary"><Link href="/pricing">{t('pricing.cta')}<ArrowRight className="rtl:-scale-x-100" /></Link></Button>}
        />
        <Reveal><PricingTeaser /></Reveal>
      </Section>

      {/* Testimonials (examples) */}
      <Section labelledBy="testimonials-title" className="cv-auto">
        <SectionHeader id="testimonials-title" eyebrow={t('testimonials.eyebrow')} title={t('testimonials.title')} subtitle={t('testimonials.subtitle')} />
        <Reveal className="columns-1 gap-4 md:columns-2 lg:columns-3 [&>*]:mb-4" stagger={0.06}>
          {testimonials.map((q, i) => (
            <figure key={i} className="flex break-inside-avoid flex-col gap-4 rounded-lg border border-line bg-surface-1 p-6">
              <div className="flex items-center justify-between">
                <Quote className="size-5 text-text-muted rtl:-scale-x-100" aria-hidden />
                <DemoTag label={t('testimonials.example')} />
              </div>
              <blockquote className="t-body-l text-text">{q.quote}</blockquote>
              <figcaption className="flex items-center gap-3">
                <Avatar seed={q.name} name={q.name} size={36} />
                <span className="flex flex-col">
                  <span className="t-label text-text">{q.name}</span>
                  <span className="t-caption text-text-muted">{q.role}</span>
                </span>
              </figcaption>
            </figure>
          ))}
        </Reveal>
      </Section>

      {/* FAQ */}
      <Section labelledBy="faq-title" className="cv-auto max-w-4xl">
        <SectionHeader id="faq-title" eyebrow={t('faq.eyebrow')} title={t('faq.title')} align="center" />
        <Faq items={faq} idPrefix="home-faq" />
      </Section>

      {/* Infinite marquee */}
      <div className="border-y border-line py-6 md:py-8" aria-hidden>
        <Marquee duration={45}>
          {marquee.map((m) => (
            <span key={m} className="flex items-center gap-10 whitespace-nowrap">
              <span className="t-display-m uppercase text-text">{m}</span>
              <Spark className="size-5 text-text-muted" />
            </span>
          ))}
        </Marquee>
      </div>

      {/* CTA */}
      <Section labelledBy="cta-title" className="pb-0 md:pb-0">
        <div className="relative isolate overflow-hidden rounded-lg border border-line bg-surface-1 px-6 py-16 text-center md:py-24">
          <EmberField count={90} />
          <div className="relative flex flex-col items-center gap-5">
            <h2 id="cta-title" className="t-display-l max-w-3xl text-balance">{t('cta.title')}</h2>
            <p className="max-w-lg t-body-l text-text-muted">{t('cta.subtitle')}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button asChild variant="primary" size="xl" data-testid="home-cta-start"><Link href="/signup">{t('cta.primary')}</Link></Button>
              <Button asChild variant="secondary" size="xl"><Link href="/explore">{t('cta.secondary')}</Link></Button>
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}
