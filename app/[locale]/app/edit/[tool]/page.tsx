import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { EditStudio } from '@/components/edit/edit-studio';
import { editTools, getTool, type EditToolSlug } from '@/lib/catalog/tools';
import { l10n } from '@/lib/utils';
import { hiddenTools } from '@/lib/server/ready';

type Props = { params: Promise<{ locale: string; tool: string }>; searchParams: Promise<{ src?: string | string[] }> };

const isTool = (s: string): s is EditToolSlug => (editTools as readonly string[]).includes(s);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, tool } = await params;
  const def = isTool(tool) ? getTool(tool) : undefined;
  return { title: def ? l10n(def.name, locale) : undefined };
}

export default async function EditToolPage({ params, searchParams }: Props) {
  const { locale, tool } = await params;
  setRequestLocale(locale);
  if (!isTool(tool)) notFound();
  // not ready yet (config/availability READY_FLAGS): no page until its flag is on
  if ((await hiddenTools()).includes(tool)) notFound();
  const sp = await searchParams;
  const raw = Array.isArray(sp.src) ? sp.src[0] : sp.src;
  // only same-origin paths or http(s) URLs are accepted as a source
  const src = raw && (raw.startsWith('/') && !raw.startsWith('//') || /^https?:\/\//.test(raw)) ? raw.slice(0, 2048) : undefined;
  return <EditStudio key={`${tool}-${src ?? ''}`} slug={tool} src={src} />;
}
