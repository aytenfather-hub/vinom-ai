import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AudioStudio } from '@/components/audio/audio-studio';
import { audioTabs, type AudioTab } from '@/components/audio/audio-data';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ tab?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'audio' });
  return { title: t('meta.title'), description: t('meta.description') };
}

export default async function AudioPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const raw = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const tab: AudioTab = (audioTabs as readonly string[]).includes(raw ?? '') ? (raw as AudioTab) : 'tts';
  return <AudioStudio initialTab={tab} />;
}
