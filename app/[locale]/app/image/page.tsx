import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ImageStudio, type ImageStudioInit } from '@/components/image/image-studio';

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'image' });
  return { title: t('meta.title'), description: t('meta.description') };
}

/** /app/image — Image studio. Query: ?model=&prompt=&ref=&ar=&preset= */
export default async function ImagePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SP }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const init: ImageStudioInit = { model: one(sp.model), prompt: one(sp.prompt), ref: one(sp.ref), ar: one(sp.ar), preset: one(sp.preset) };
  // remount when the query changes (e.g. "Edit" / "Recreate" from a result while already on this page)
  return <ImageStudio key={JSON.stringify(init)} init={init} />;
}
