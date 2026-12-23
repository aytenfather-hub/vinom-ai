import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Gift, Link2, UserPlus } from 'lucide-react';
import { ReferralShare } from '@/components/community/referral-share';
import { REFERRAL } from '@/components/community/referral';
import { PageHero } from '@/components/content/page-hero';
import { Reveal } from '@/components/content/reveal';
import { Credits } from '@/components/ui/spark';
import { GenArt } from '@/components/media/gen-art';
import { hiddenPages } from '@/lib/server/ready';
import { notFound } from 'next/navigation';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'content' });
  return { title: t('referral.meta.title'), description: t('referral.meta.description', { n: REFERRAL.reward }), alternates: alternatesFor(locale, '/referral') };
}

const STEPS = [
  { key: 'share', Icon: Link2 },
  { key: 'join', Icon: UserPlus },
  { key: 'earn', Icon: Gift },
] as const;

export default async function ReferralPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  // not live yet (config/availability READY_PAGES): no page until its flag is on
  if ((await hiddenPages()).includes('/referral')) notFound();
  const t = await getTranslations('content');
  const vals = { give: REFERRAL.friendBonus, get: REFERRAL.reward, cap: REFERRAL.monthlyCap };

  return (
    <>
      <PageHero eyebrow={t('referral.eyebrow')} title={t('referral.title')} lede={t('referral.lede', vals)} />

      <div className="container-page grid gap-6 pb-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-stretch">
        <Reveal className="grid grid-cols-2 gap-3">
          {(['give', 'get'] as const).map((k) => (
            <div key={k} className="relative min-h-48 overflow-hidden rounded-lg">
              <GenArt seed={`referral-${k}`} rounded={false} className="absolute inset-0" />
              <div className="relative flex h-full min-h-48 flex-col justify-between bg-[linear-gradient(to_top,var(--scrim),transparent)] p-5">
                <p className="t-label text-bone/85">{t(`referral.${k}Label`)}</p>
                <div>
                  <Credits value={vals[k]} className="text-[40px] text-bone" />
                  <p className="mt-1 t-caption text-bone/85">{t(`referral.${k}Body`)}</p>
                </div>
              </div>
            </div>
          ))}
        </Reveal>
        <Reveal delay={0.06}><ReferralShare /></Reveal>
      </div>

      <section aria-labelledby="how-referral" className="container-page py-12 md:py-16">
        <h2 id="how-referral" className="mb-8 t-display-m">{t('referral.howTitle')}</h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map(({ key, Icon }, i) => (
            <Reveal as="li" key={key} delay={i * 0.06} className="relative rounded-lg border border-line bg-surface-1 p-6">
              <span className="absolute end-5 top-5 font-mono text-[13px] text-text-muted">0{i + 1}</span>
              <span className="mb-4 grid size-10 place-items-center rounded-md bg-surface-2"><Icon className="size-5 text-text" aria-hidden /></span>
              <h3 className="text-[17px] font-semibold text-text">{t(`referral.steps.${key}.title`)}</h3>
              <p className="mt-1.5 t-body text-text-muted">{t(`referral.steps.${key}.body`, vals)}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      <section aria-labelledby="referral-terms" className="container-page pb-20 pt-4">
        <div className="max-w-3xl rounded-lg border border-line p-6 md:p-8">
          <h2 id="referral-terms" className="text-[20px] font-bold text-text">{t('referral.termsTitle')}</h2>
          <ul className="mt-4 flex flex-col gap-3">
            {[0, 1, 2, 3, 4, 5].map((k) => (
              <li key={k} className="flex gap-3 t-body text-text-muted"><span aria-hidden className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-text-muted" />{t(`referral.terms.${k}`, vals)}</li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
