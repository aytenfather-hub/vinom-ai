import { alternatesFor } from '@/i18n/routing';
import { TRIAL_CREDITS } from '@/config/plans';
import type { Metadata } from 'next';
import { CompanyCard } from '@/components/company/company-card';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Eye, Fingerprint, Image as ImageIcon, Languages } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DemoTag } from '@/components/ui/badge';
import { Spark } from '@/components/ui/spark';
import { MediaTile } from '@/components/media/media-tile';
import { PageHero, SectionHeading } from '@/components/company/page-hero';
import { pickImage, pickVideo } from '@/lib/samples';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'marketing.about' });
  return { title: t('meta.title'), description: t('meta.description'), alternates: alternatesFor(locale, '/about') };
}

const VALUES = [
  { key: 'content', Icon: ImageIcon },
  { key: 'credits', Icon: Eye },
  { key: 'arabic', Icon: Languages },
  { key: 'consent', Icon: Fingerprint },
] as const;
const TIMELINE = ['t2024', 't2025a', 't2025b', 't2026', 'next'] as const;

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('marketing.about');
  const vid = pickVideo('4:5', 'about-story');
  const img = pickImage('1:1', 'about-mosaic');
  return (
    <>
      <PageHero eyebrow={t('eyebrow')} title={t('title')} body={t('body')} />

      <section className="container-page grid items-center gap-10 py-10 md:py-16 lg:grid-cols-2" aria-labelledby="about-story">
        <div className="flex flex-col gap-4">
          <span className="t-label text-text-muted">{t('story.eyebrow')}</span>
          <h2 id="about-story" className="t-display-m">{t('story.title')}</h2>
          <p className="t-body-l text-text-muted">{t('story.p1')}</p>
          <p className="t-body-l text-text-muted">{t('story.p2')}</p>
          <p className="t-body-l text-text-muted">{t('story.p3')}</p>
        </div>
        <div className="relative grid grid-cols-[3fr_2fr] gap-3">
          <MediaTile kind="video" src={vid.file} poster={vid.poster} width={vid.width} height={vid.height} alt={t('story.mediaAlt')} className="rounded-lg" />
          <div className="flex flex-col gap-3">
            <MediaTile kind="image" src={img.file} width={img.width} height={img.height} alt="" className="rounded-lg" />
            <div className="flex flex-1 flex-col justify-end gap-2 rounded-lg border border-line bg-surface-1 p-4">
              <Spark className="size-5 text-ember-ink" />
              <p className="font-[family-name:var(--font-ar-display)] text-[22px] font-bold leading-snug text-text" lang="ar" dir="rtl">خلّي فكرتك تتحرك</p>
              <p className="t-caption text-text-muted" lang="en" dir="ltr">Make it move.</p>
            </div>
          </div>
          <DemoTag label={t('sample')} className="absolute start-3 top-3" />
        </div>
      </section>

      <section className="container-page py-10 md:py-16" aria-labelledby="about-pillars">
        <ul className="grid gap-3 sm:grid-cols-3" aria-labelledby="about-pillars">
          {(['languages', 'balance', 'hidden'] as const).map((k) => (
            <li key={k} className="rounded-lg border border-line bg-surface-1 p-6">
              <p className="font-mono text-[44px] font-semibold leading-none text-text" dir="ltr">{t(`pillars.${k}.n`)}</p>
              <p className="mt-2 t-body text-text-muted">{t(`pillars.${k}.label`)}</p>
            </li>
          ))}
        </ul>
        <h2 id="about-pillars" className="sr-only">{t('pillars.title')}</h2>
      </section>

      <section className="container-page py-10 md:py-16" aria-labelledby="about-values">
        <SectionHeading id="about-values" eyebrow={t('values.eyebrow')} title={t('values.title')} />
        <div className="grid gap-3 sm:grid-cols-2">
          {VALUES.map(({ key, Icon }) => (
            <Card key={key} className="flex gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-2"><Icon className="size-5" aria-hidden /></span>
              <div>
                <h3 className="text-[17px] font-semibold text-text">{t(`values.items.${key}.title`)}</h3>
                <p className="mt-1 t-body text-text-muted">{t(`values.items.${key}.body`)}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section className="container-page py-10 md:py-16" aria-labelledby="about-timeline">
        <SectionHeading id="about-timeline" eyebrow={t('timeline.eyebrow')} title={t('timeline.title')} />
        <ol className="relative flex flex-col gap-8 border-s border-line ps-6 md:ps-8">
          {TIMELINE.map((k) => (
            <li key={k} className="relative">
              <span className={k === 't2026' ? 'absolute -start-[31px] top-1 size-3 rounded-full bg-ember md:-start-[39px]' : 'absolute -start-[31px] top-1 size-3 rounded-full border-2 border-line bg-ink md:-start-[39px]'} aria-hidden />
              <p className="font-mono text-[13px] text-text-muted">{t(`timeline.items.${k}.date`)}</p>
              <h3 className="mt-1 text-[18px] font-semibold text-text">{t(`timeline.items.${k}.title`)}</h3>
              <p className="mt-1 max-w-2xl t-body text-text-muted">{t(`timeline.items.${k}.body`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="container-page py-10 md:py-16">
        <div className="flex flex-col items-start gap-5 rounded-lg border border-line bg-surface-1 p-6 md:flex-row md:items-center md:justify-between md:p-10">
          <div>
            <h2 className="t-display-m">{t('cta.title')}</h2>
            <p className="mt-2 max-w-xl t-body-l text-text-muted">{t('cta.body', { n: TRIAL_CREDITS })}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="primary" size="lg"><Link href="/signup">{t('cta.start')}</Link></Button>
            <Button asChild variant="secondary" size="lg"><Link href="/contact">{t('cta.contact')}</Link></Button>
          </div>
        </div>
      </section>
      <CompanyCard className="container-page py-10 md:py-16" />
    </>
  );
}
