import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SongsStudio } from '@/components/songs/songs-studio';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'songs' });
  return { title: t('title'), description: t('subtitle') };
}

/** /app/songs — songs studio (flag `studio.songs`; "coming soon" while off). */
export default async function SongsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <SongsStudio />;
}
