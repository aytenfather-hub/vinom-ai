'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { DemoTag } from '@/components/ui/badge';
import { PillTabs } from '@/components/ui/tabs';
import { MediaTile } from '@/components/media/media-tile';
import { HistoryList } from '@/components/studio/results-panel';
import { videoActions } from '@/components/studio/result-card';
import { useGenerations } from '@/lib/api/hooks';
import { pickVideo } from '@/lib/samples';
import { AdEditor } from './editor';
import { AD_TYPES, ASPECTS, DURATIONS, HOOKS, defaultBrief, type AdBrief, type AdType } from './types';

import { useSessionState } from '@/lib/use-session-state';
type Format = 'tiktok' | 'ugc' | 'commercial';
const GALLERY: { id: string; format: Format; adType: AdType; aspectRatio: string; duration: number; hook: string; setting: string }[] = [
  { id: 'g1', format: 'tiktok', adType: 'hyper-motion', aspectRatio: '9:16', duration: 10, hook: 'reveal', setting: 'studio' },
  { id: 'g2', format: 'ugc', adType: 'ugc', aspectRatio: '9:16', duration: 15, hook: 'testimonial', setting: 'kitchen' },
  { id: 'g3', format: 'commercial', adType: 'commercial', aspectRatio: '16:9', duration: 20, hook: 'claim', setting: 'desert' },
  { id: 'g4', format: 'tiktok', adType: 'unboxing', aspectRatio: '9:16', duration: 10, hook: 'question', setting: 'majlis' },
  { id: 'g5', format: 'commercial', adType: 'tv-spot', aspectRatio: '16:9', duration: 30, hook: 'beforeAfter', setting: 'street' },
  { id: 'g6', format: 'ugc', adType: 'ugc', aspectRatio: '1:1', duration: 10, hook: 'problem', setting: 'office' },
  { id: 'g7', format: 'tiktok', adType: 'ugc', aspectRatio: '9:16', duration: 5, hook: 'claim', setting: 'gym' },
  { id: 'g8', format: 'commercial', adType: 'commercial', aspectRatio: '4:5', duration: 15, hook: 'reveal', setting: 'beach' },
];

/** Reads prefill from the URL (e.g. "Make mine like this" from Ad Reference). */
function briefFromParams(sp: URLSearchParams): Partial<AdBrief> {
  const out: Partial<AdBrief> = {};
  const adType = sp.get('adType');
  if (adType && (AD_TYPES as string[]).includes(adType)) out.adType = adType as AdType;
  const dur = Number(sp.get('duration'));
  if ((DURATIONS as readonly number[]).includes(dur)) out.duration = dur;
  const ar = sp.get('aspect');
  if (ar && (ASPECTS as readonly string[]).includes(ar)) out.aspectRatio = ar;
  const hook = sp.get('hook');
  if (hook && (HOOKS as readonly string[]).includes(hook)) out.hook = hook;
  const desc = sp.get('description');
  if (desc) out.description = desc.slice(0, 2000);
  const name = sp.get('name');
  if (name) out.productName = name.slice(0, 120);
  const img = sp.get('image');
  if (img && img.startsWith('/samples/')) out.productImage = img;
  return out;
}

export function MarketingHome() {
  const t = useTranslations('mstudio');
  const sp = useSearchParams();
  const [brief, setBrief] = React.useState<AdBrief>(() => ({ ...defaultBrief(), ...briefFromParams(new URLSearchParams(sp.toString())) }));
  const recent = useGenerations({ toolPrefix: 'mstudio', limit: 4 });
  const [filter, setFilter] = useSessionState<'all' | Format>('filter', 'all');

  const tryItem = (it: (typeof GALLERY)[number]) => {
    setBrief((b) => ({ ...b, adType: it.adType, aspectRatio: it.aspectRatio, duration: it.duration, hook: it.hook, setting: it.setting, description: t(`gallery.items.${it.id}.brief`) }));
    document.getElementById('ad-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast.success(t('gallery.prefilled'));
  };
  const items = GALLERY.filter((g) => filter === 'all' || g.format === filter);

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-10 px-3 py-6 sm:px-6 lg:py-8">
      <header className="max-w-2xl">
        <p className="t-caption font-semibold uppercase tracking-wide text-text-muted">{t('hero.kicker')}</p>
        <h1 className="mt-2 t-display-l">{t('hero.title')}</h1>
        <p className="mt-3 t-body-l text-text-muted">{t('hero.body')}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm"><Link href="/app/marketing/url-to-ad"><Wand2 />{t('hero.fromUrl')}</Link></Button>
          <Button asChild variant="ghost" size="sm"><Link href="/app/marketing/ad-reference">{t('hero.fromReference')}<ArrowRight className="rtl:-scale-x-100" /></Link></Button>
        </div>
      </header>

      <AdEditor brief={brief} setBrief={setBrief} />

      {(recent.data?.items.length ?? 0) > 0 && (
        <section aria-labelledby="ms-recent">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="ms-recent" className="text-[18px] font-semibold">{t('home.recent')}</h2>
            <Button asChild variant="ghost" size="sm"><Link href="/app/marketing/generations">{t('home.seeAll')}<ArrowRight className="rtl:-scale-x-100" /></Link></Button>
          </div>
          <HistoryList items={recent.data!.items} view="grid" zoom={4} actions={videoActions} />
        </section>
      )}

      <section aria-labelledby="ms-gallery" data-testid="formats-gallery">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="ms-gallery" className="t-display-m">{t('gallery.title')}</h2>
            <p className="mt-1 t-body text-text-muted">{t('gallery.body')}</p>
          </div>
          <PillTabs value={filter} onChange={setFilter} className="sm:w-auto" layoutId="ms-gallery-filter"
            items={[{ value: 'all', label: t('gallery.filters.all') }, { value: 'tiktok', label: t('gallery.filters.tiktok') }, { value: 'ugc', label: t('gallery.filters.ugc') }, { value: 'commercial', label: t('gallery.filters.commercial') }]} />
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {items.map((it) => {
            const v = pickVideo(it.aspectRatio, `ms-${it.id}`);
            return (
              <article key={it.id} className="group flex flex-col overflow-hidden rounded-md border border-line bg-surface-1" data-testid={`gallery-${it.id}`}>
                <div className="relative">
                  <MediaTile kind="video" src={v.file} poster={v.poster} width={v.width} height={v.height} rounded={false} className="aspect-[4/5]" />
                  <DemoTag className="absolute end-2 top-2" label={t('demo')} />
                </div>
                <div className="flex flex-1 flex-col gap-2 p-3">
                  <div className="flex items-center gap-1.5 t-caption text-text-muted">
                    <span>{t(`gallery.filters.${it.format}`)}</span><span aria-hidden>·</span><span dir="ltr">{it.aspectRatio}</span><span aria-hidden>·</span><span dir="ltr">{it.duration}s</span>
                  </div>
                  <h3 className="line-clamp-2 t-label text-text">{t(`gallery.items.${it.id}.title`)}</h3>
                  <Button variant="secondary" size="sm" className="mt-auto" onClick={() => tryItem(it)} data-testid={`try-${it.id}`}>{t('gallery.try')}</Button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
