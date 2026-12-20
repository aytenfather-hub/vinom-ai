import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AppsStore } from '@/components/apps/apps-store';
import { ProductAdFeature } from '@/components/apps/product-ad-feature';
import { isRealData } from '@/lib/env';
import { adOn } from '@/lib/server/ads/product-ad';
import { getSessionUser } from '@/lib/server/session';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'apps' });
  return { title: t('meta.title'), description: t('meta.description') };
}

export default async function AppsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = isRealData() ? await getSessionUser().catch(() => null) : null;
  const showAd = user ? await adOn(user).catch(() => false) : false;
  return (
    <>
      {showAd ? <div className="container-page pt-6 md:pt-10"><ProductAdFeature /></div> : null}
      <AppsStore />
    </>
  );
}
