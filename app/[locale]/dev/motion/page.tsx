import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MarketingHeader } from '@/components/layout/marketing-header';
import { MotionShowcase } from '@/components/motion/showcase';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'dev.motion.meta' });
  return { title: t('title'), description: t('description'), robots: { index: false, follow: false } };
}

export default async function MotionPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('dev.motion');
  return (
    <>
      <MarketingHeader />
      <main id="main" className="container-page py-12 md:py-16">
        <header className="mb-10 flex max-w-2xl flex-col gap-3">
          <span className="t-label uppercase tracking-[.14em] text-text-muted">{t('eyebrow')}</span>
          <h1 className="t-display-l">{t('title')}</h1>
          <p className="t-body-l text-text-muted">{t('subtitle')}</p>
        </header>
        <MotionShowcase />
      </main>
    </>
  );
}
