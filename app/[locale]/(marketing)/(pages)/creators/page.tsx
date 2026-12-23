import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BadgeCheck, Coins, Megaphone, Rocket, Sparkles, Users } from 'lucide-react';
import { featuredCreators } from '@/lib/server/community';
import { CreatorApplyForm } from '@/components/community/creator-apply-form';
import { PageHero } from '@/components/content/page-hero';
import { Reveal } from '@/components/content/reveal';
import { GenArt } from '@/components/media/gen-art';
import { Avatar } from '@/components/ui/avatar';
import { DemoTag } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Credits } from '@/components/ui/spark';
import { Link } from '@/i18n/navigation';
import { cn, fmtNumber } from '@/lib/utils';
import { creatorsApplyOpen } from '@/lib/server/ready';
import { COMPANY } from '@/config/company';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'content' });
  return { title: t('creators.meta.title'), description: t('creators.meta.description'), alternates: alternatesFor(locale, '/creators') };
}

const BENEFITS = [
  { key: 'credits', Icon: Coins },
  { key: 'early', Icon: Rocket },
  { key: 'featured', Icon: Megaphone },
  { key: 'badge', Icon: BadgeCheck },
  { key: 'community', Icon: Users },
  { key: 'campaigns', Icon: Sparkles },
] as const;

const TIERS = [
  { key: 'rising', credits: 300, perks: 3 },
  { key: 'featured', credits: 1500, perks: 4, highlight: true },
  { key: 'partner', credits: 5000, perks: 4 },
] as const;

const compact = (n: number, locale: string) => new Intl.NumberFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);

export default async function CreatorsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('content');
  const tc = await getTranslations('common');
  const creators = featuredCreators(6);
  const applyOpen = await creatorsApplyOpen();

  return (
    <>
      <PageHero
        eyebrow={t('creators.eyebrow')}
        title={t('creators.title')}
        lede={t('creators.lede')}
        actions={
          <>
            <Button asChild variant="primary" size="lg"><a href="#apply" data-testid="creators-apply-cta">{t('creators.applyCta')}</a></Button>
            <Button asChild variant="secondary" size="lg"><Link href="/explore">{t('creators.seeWork')}</Link></Button>
          </>
        }
        aside={
          <div className="grid w-full grid-cols-3 gap-2 lg:w-[360px]">
            {creators.slice(0, 3).map((c, i) => (
              <div key={c.username} className={cn('relative overflow-hidden rounded-md', i === 1 && 'translate-y-6')}>
                {c.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.cover} alt="" className="aspect-[3/4] w-full object-cover" />
                ) : <GenArt seed={c.username} className="aspect-[3/4] w-full" rounded={false} />}
                <span className="absolute inset-x-1.5 bottom-1.5 flex items-center gap-1 rounded-sm bg-scrim px-1.5 py-1 backdrop-blur-sm">
                  <Avatar seed={c.avatarSeed} name={c.displayName} size={16} />
                  <span className="truncate text-[10px] font-medium text-bone">{c.displayName}</span>
                </span>
              </div>
            ))}
          </div>
        }
      />

      <section aria-labelledby="benefits" className="container-page py-12 md:py-16">
        <h2 id="benefits" className="mb-8 t-display-m">{t('creators.benefitsTitle')}</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {BENEFITS.map(({ key, Icon }, i) => (
            <Reveal as="li" key={key} delay={(i % 3) * 0.05} className="rounded-lg border border-line bg-surface-1 p-5">
              <span className="mb-4 grid size-10 place-items-center rounded-md bg-surface-2 text-text"><Icon className="size-5" aria-hidden /></span>
              <h3 className="text-[17px] font-semibold text-text">{t(`creators.benefits.${key}.title`)}</h3>
              <p className="mt-1.5 t-body text-text-muted">{t(`creators.benefits.${key}.body`)}</p>
            </Reveal>
          ))}
        </ul>
      </section>

      <section aria-labelledby="tiers" className="container-page py-12 md:py-16">
        <div className="mb-8 max-w-2xl">
          <h2 id="tiers" className="t-display-m">{t('creators.tiersTitle')}</h2>
          <p className="mt-2 t-body-l text-text-muted">{t('creators.tiersLede')}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {TIERS.map((tier, i) => (
            <Reveal key={tier.key} delay={i * 0.06} className={cn('flex flex-col rounded-lg border bg-surface-1 p-6', 'highlight' in tier && tier.highlight ? 'border-text/40 shadow-pop' : 'border-line')}>
              <p className="t-label text-text-muted">{t(`creators.tiers.${tier.key}.req`)}</p>
              <h3 className="mt-2 text-[24px] font-bold text-text">{t(`creators.tiers.${tier.key}.name`)}</h3>
              <p className="mt-4 flex items-baseline gap-2">
                <Credits value={fmtNumber(tier.credits, locale)} className="text-[28px] text-text" />
                <span className="t-caption text-text-muted">{t('creators.perMonth')}</span>
              </p>
              <ul className="mt-5 flex flex-col gap-2.5 border-t border-line pt-5">
                {Array.from({ length: tier.perks }, (_, k) => (
                  <li key={k} className="flex gap-2.5 t-body text-text"><BadgeCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />{t(`creators.tiers.${tier.key}.perks.${k}`)}</li>
                ))}
              </ul>
            </Reveal>
          ))}
        </div>
      </section>

      <section aria-labelledby="featured-creators" className="container-page py-12 md:py-16">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="featured-creators" className="t-display-m">{t('creators.featuredTitle')}</h2>
            <p className="mt-2 t-body text-text-muted">{t('creators.featuredLede')}</p>
          </div>
          <DemoTag label={tc('demo')} />
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-6">
          {creators.map((c, i) => (
            <Reveal as="li" key={c.username} delay={(i % 6) * 0.04}>
              <Link href={`/u/${c.username}`} className="group block overflow-hidden rounded-lg border border-line bg-surface-1 transition-colors hover:bg-surface-2" data-testid="featured-creator">
                <div className="relative overflow-hidden">
                  {c.cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.cover} alt="" loading="lazy" className="aspect-square w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none" />
                  ) : <GenArt seed={c.username} className="aspect-square w-full" rounded={false} />}
                  <DemoTag label={tc('demo')} className="absolute start-2 top-2" />
                </div>
                <div className="flex items-center gap-2 p-3">
                  <Avatar seed={c.avatarSeed} name={c.displayName} size={32} />
                  <div className="min-w-0">
                    <p className="truncate t-label text-text">{c.displayName}</p>
                    <p className="truncate t-caption text-text-muted">{t('creators.followers', { n: compact(c.followers, locale) })}</p>
                  </div>
                </div>
              </Link>
            </Reveal>
          ))}
        </ul>
      </section>

      <section id="apply" aria-labelledby="apply-title" className="container-page scroll-mt-24 py-12 md:py-16">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-12">
          <div>
            <h2 id="apply-title" className="t-display-m">{t('creators.applyTitle')}</h2>
            <p className="mt-3 t-body-l text-text-muted">{t('creators.applyLede')}</p>
            <ol className="mt-6 flex flex-col gap-4">
              {[0, 1, 2].map((k) => (
                <li key={k} className="flex gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-sm bg-surface-2 font-mono text-[13px] text-text">{k + 1}</span>
                  <span className="pt-1 t-body text-text">{t(`creators.steps.${k}`)}</span>
                </li>
              ))}
            </ol>
          </div>
          {applyOpen ? <CreatorApplyForm /> : (
            // the online form is not open yet (flag ready.creators_apply): apply by email instead
            <div className="flex flex-col items-start gap-4 rounded-lg border border-line bg-surface-1 p-6" data-testid="creators-apply-email">
              <p className="t-body-l text-text">{t('creators.applyByEmail')}</p>
              <Button asChild variant="primary" size="lg"><a href={`mailto:${COMPANY.email.support}?subject=${encodeURIComponent('VINOM creators')}`}>{t('creators.applyEmailCta')}</a></Button>
              <span className="t-caption text-text-muted" dir="ltr">{COMPANY.email.support}</span>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
