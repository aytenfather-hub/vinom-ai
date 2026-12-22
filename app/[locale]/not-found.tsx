import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { MarketingHeader } from '@/components/layout/marketing-header';
import { FooterCompact } from '@/components/layout/footer';
import { NotFoundArt } from '@/components/marketing/error-art';

export default async function NotFound() {
  const t = await getTranslations('errors');
  return (
    <>
      <MarketingHeader />
      <main className="container-page flex min-h-[70dvh] flex-col items-center justify-center gap-6 py-16 text-center">
        <NotFoundArt />
        <h1 className="t-display-l">{t('404.title')}</h1>
        <p className="max-w-md t-body-l text-text-muted">{t('404.body')}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild variant="primary" size="lg"><Link href="/">{t('404.home')}</Link></Button>
          <Button asChild variant="secondary" size="lg"><Link href="/explore">{t('404.explore')}</Link></Button>
        </div>
      </main>
      <FooterCompact />
    </>
  );
}
