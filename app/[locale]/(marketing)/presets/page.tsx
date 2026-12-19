import { alternatesFor } from '@/i18n/routing';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { presetCategories, presets, type PresetCategory } from '@/lib/catalog/presets';
import { PresetsBrowser } from '@/components/community/presets-browser';
import type { PublicPreset } from '@/components/community/preset-types';
import { PageHero } from '@/components/content/page-hero';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { fmtNumber } from '@/lib/utils';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'presets' });
  return { title: t('meta.title'), description: t('meta.description', { n: presets.length }), alternates: alternatesFor(locale, '/presets') };
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function PresetsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations('presets');
  // Strip the server-only hidden prompt before anything reaches the browser.
  const list: PublicPreset[] = presets.map((p, order) => ({
    id: p.id, category: p.category, name: p.name, description: p.description, kind: p.kind, models: p.models, seed: p.seed, popularity: p.popularity, isNew: p.isNew, order,
  }));
  const catRaw = one(sp.category);
  const category = presetCategories.some((c) => c.id === catRaw) ? (catRaw as PresetCategory) : 'all';
  const kindRaw = one(sp.kind);
  const kind = kindRaw === 'video' || kindRaw === 'image' ? kindRaw : 'all';
  const sort = one(sp.sort) === 'new' ? 'new' : 'popular';
  const presetId = one(sp.preset);

  return (
    <>
      <PageHero
        eyebrow={t('eyebrow')}
        title={t('title')}
        lede={t('lede', { n: fmtNumber(presets.length, locale) })}
        actions={<Button asChild variant="primary" size="lg"><Link href="/app/video" data-testid="presets-open-studio">{t('openStudio')}</Link></Button>}
      />
      <div className="container-page pb-16">
        <PresetsBrowser presets={list} initial={{ category, kind, sort, q: one(sp.q).slice(0, 60), preset: list.some((p) => p.id === presetId) ? presetId : undefined }} />
      </div>
    </>
  );
}
