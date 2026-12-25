import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { VideoEditor } from '@/components/editor/video-editor';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'editor' });
  return { title: t('title'), description: t('subtitle') };
}

/** /app/editor — video editor (flag `studio.video_editor`; "coming soon" while off). */
export default async function EditorPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ asset?: string | string[]; from?: string | string[] }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const raw = sp.asset;
  const id = Array.isArray(raw) ? raw[0] : raw;
  // ?asset=<id> — open one of your library videos ("Use in…"); the id is only looked up through your own library API
  const assetId = id && /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : undefined;
  // ?from=film — Film Studio handed its finished shots over (sessionStorage, this tab only)
  const fromFilm = sp.from === 'film';
  return <VideoEditor key={assetId ?? (fromFilm ? 'film' : '')} assetId={assetId} fromFilm={fromFilm} />;
}
