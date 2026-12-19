import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { VideoEditor } from '@/components/editor/video-editor';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'editor' });
  return { title: t('title'), description: t('subtitle') };
}

/** /app/editor — video editor (flag `studio.video_editor`; "coming soon" while off). */
export default async function EditorPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <VideoEditor />;
}
