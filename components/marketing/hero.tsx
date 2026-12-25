import { useTranslations } from 'next-intl';
import { LogoIntro } from '@/components/brand/logo-intro';
import { EmberField } from '@/components/motion/ember-field';
import { CursorGlow } from '@/components/motion/cursor-glow';
import { SplitReveal } from '@/components/motion/reveal';
import { QuickPrompt } from './quick-prompt';
import { HeroWall } from './hero-wall';
import { plans } from '@/config/plans';
import { TRIAL_CREDITS } from '@/config/plans';

/** the free trial credits (config/plans), never typed into the text */
const FREE_DAILY = TRIAL_CREDITS; // the one-time free trial (config/plans)

/** `globalModels` (switch home.global_message): the global-platform message, with the real number of models */
export function HomeHero({ heroWall = false, globalModels }: { heroWall?: boolean; globalModels?: number }) {
  const t = useTranslations('home.hero');
  return (
    <section className="relative isolate -mt-16 overflow-hidden pt-16" aria-labelledby="hero-title">
      <HeroWall initialOn={heroWall} />
      <EmberField />
      <CursorGlow />
      <div className="container-page relative flex min-h-[min(92svh,900px)] flex-col items-center justify-center gap-6 py-14 text-center md:gap-7">
        <LogoIntro size={52} />
        <span className="t-label uppercase tracking-[.16em] text-text-muted">{globalModels ? t('eyebrowGlobal') : t('eyebrow')}</span>
        <SplitReveal as="h1" id="hero-title" trigger="load" delay={0.15} className="t-display-xl max-w-4xl text-balance">
          {t('title')}
        </SplitReveal>
        <p className="max-w-xl t-body-l text-text-muted">{globalModels ? t('subtitleGlobal', { models: globalModels }) : t('subtitle')}</p>
        <QuickPrompt className="mt-2" />
        <p className="t-caption text-text-muted">{t('trust', { n: FREE_DAILY })}</p>
      </div>
    </section>
  );
}
