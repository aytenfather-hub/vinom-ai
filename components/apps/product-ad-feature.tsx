import { getTranslations } from 'next-intl/server';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { PRODUCT_AD_SAMPLE } from './product-ad-sample';

/** Featured «إعلان منتج / Product Ad» card with the real Fruit Box sample. Rendered only where the flag allows it. */
export async function ProductAdFeature({ className }: { className?: string }) {
  const t = await getTranslations('apps.productAd');
  return (
    <section className={className} aria-labelledby="product-ad-feature" data-testid="product-ad-feature">
      <div className="grid overflow-hidden rounded-lg border border-line bg-surface-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="relative mx-auto aspect-[9/16] w-full max-w-[260px] bg-black md:max-w-[300px]">
          <video src={PRODUCT_AD_SAMPLE.src} poster={PRODUCT_AD_SAMPLE.poster} muted loop autoPlay playsInline preload="none"
            className="absolute inset-0 size-full object-cover" aria-label={t('sample')} data-testid="product-ad-feature-video" />
        </div>
        <div className="flex flex-col justify-center gap-3 p-6 md:p-8">
          <Badge variant="new" className="w-fit">{t('badge')}</Badge>
          <h2 id="product-ad-feature" className="t-display-m">{t('name')}</h2>
          <p className="t-body-l text-text-muted">{t('tagline')}</p>
          <p className="t-caption text-text-muted">{t('sample')}</p>
          <Link href="/app/apps/product-ad" className="mt-2 inline-flex h-11 w-fit items-center gap-2 rounded-pill bg-ember px-5 t-label font-bold text-on-ember shadow-ember hover:brightness-110" data-testid="product-ad-feature-cta">
            <Sparkles className="size-4" aria-hidden />{t('cta')}<ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
