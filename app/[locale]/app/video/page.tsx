import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { VideoStudio, type VideoStudioInit } from '@/components/video/video-studio';

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'video' });
  return { title: t('meta.title'), description: t('meta.description') };
}

/** /app/video — Video studio (Create / Edit / Motion Control). Query: ?tab=&model=&prompt=&preset=&start=&op=&src= */
export default async function VideoPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SP }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const init: VideoStudioInit = {
    model: one(sp.model), prompt: one(sp.prompt), preset: one(sp.preset), start: one(sp.start), tab: one(sp.tab), op: one(sp.op), src: one(sp.src),
    ar: one(sp.ar), res: one(sp.res), dur: one(sp.dur),
  };
  // remount when another page/action deep-links here with new params (tab changes inside the page use replaceState and keep state)
  const { tab: _tab, ...rest } = init;
  return <VideoStudio key={JSON.stringify(rest)} init={init} />;
}
