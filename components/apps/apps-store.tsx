'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Image as ImageIcon, Play, Search, Type, X } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { appFromCost } from '@/lib/catalog/tool-prices';
import { useDisplayTable } from '@/lib/api/catalog-prices';
import { isRealData } from '@/lib/env';
import { cn, l10n } from '@/lib/utils';
import { appCategories, visibleApps, type AppCategory, type MiniApp } from './catalog';
import { AppCover } from './app-cover';
import { useFeature } from '@/lib/api/catalog';

import { useSessionState } from '@/lib/use-session-state';

export function AppCard({ app, compact }: { app: MiniApp; compact?: boolean }) {
  const t = useTranslations('apps');
  const locale = useLocale();
  const table = useDisplayTable();
  return (
    <Link href={app.link ?? `/app/apps/${app.slug}`} className="group flex h-full flex-col overflow-hidden rounded-lg border border-line bg-surface-1 transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ultra" data-testid={`app-card-${app.slug}`}>
      <div className={cn('relative overflow-hidden bg-surface-2', compact ? 'aspect-[16/10]' : 'aspect-[4/3]')}>
        <AppCover app={app} sizes={compact ? '(min-width: 1024px) 20vw, 50vw' : '(min-width: 1280px) 25vw, (min-width: 640px) 50vw, 100vw'} className="absolute inset-0 transition-transform duration-300 group-hover:scale-[1.04]" />
        <div className="absolute start-2 top-2 flex gap-1">
          {app.tags?.includes('new') ? <Badge variant="new">{t('tag.new')}</Badge> : null}
          {app.tags?.includes('popular') ? <Badge variant="neutral">{t('tag.popular')}</Badge> : null}
        </div>
        {app.kind === 'video' ? <span className="absolute bottom-2 start-2 inline-flex items-center gap-1 rounded-sm bg-scrim px-1.5 py-1 text-[11px] text-bone"><Play className="size-3 fill-current" />{t('kind.video')}</span> : null}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="truncate t-label text-text">{l10n(app.name, locale)}</h3>
        {!compact && <p className="line-clamp-2 t-caption text-text-muted">{l10n(app.tagline, locale)}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-1.5">
          <span className="inline-flex items-center gap-1.5 t-caption text-text-muted">
            {app.input !== 'text' ? <ImageIcon className="size-3.5" aria-label={t('input.image')} /> : null}
            {app.input !== 'image' ? <Type className="size-3.5" aria-label={t('input.text')} /> : null}
            <span>{t(`category.${app.category}`)}</span>
          </span>
          {app.link ? null : <Credits value={appFromCost(app.slug, isRealData(), table)} className="text-[12px] text-ember-ink" />}
        </div>
      </div>
    </Link>
  );
}

/** The «Picks from around the world» row, in order: apps whose result fits any customer, anywhere (first 4 visible). */
export const GLOBAL_FEATURED = ['product-shot', 'talking-portrait', 'headshot', 'earth-zoom', 'action-figure', 'photo-revive'];

/** Mini-apps store: search + category filter + grid. */
export function AppsStore() {
  const t = useTranslations('apps');
  const [q, setQ] = React.useState('');
  const [cat, setCat] = useSessionState<AppCategory | 'all'>('cat', 'all');
  const miniApps = visibleApps(useFeature('apps.global_templates'));
  const cats = appCategories.filter((c) => miniApps.some((a) => a.category === c));
  const query = q.trim().toLowerCase();
  const list = miniApps.filter((a) => (cat === 'all' || a.category === cat) && (!query || [a.name.en, a.name.ar, a.tagline.en, a.tagline.ar, t(`category.${a.category}`)].some((s) => s.toLowerCase().includes(query))));
  // switch home.global_gallery: a worldwide pick (any photo, any country) under an honest heading. The earlier row
  // («Most used now») was a fixed tag, not usage data; it stays as it was while the switch is off.
  const global = useFeature('home.global_gallery');
  const featured = global
    ? GLOBAL_FEATURED.flatMap((slug) => miniApps.filter((a) => a.slug === slug))
    : miniApps.filter((a) => a.tags?.includes('popular'));

  return (
    <div className="container-page py-6 md:py-10" data-testid="apps-store">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <h1 className="t-display-l">{t('title')}</h1>
          <p className="mt-3 t-body-l text-text-muted">{t('subtitle')}</p>
        </div>
        <div className="relative w-full md:w-80">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search')} aria-label={t('search')}
            className="h-11 w-full rounded-md border border-line bg-surface-2 ps-9 pe-10 t-body text-text outline-none placeholder:text-text-muted/70 focus:border-ultra focus:ring-2 focus:ring-ultra-soft [&::-webkit-search-cancel-button]:hidden" data-testid="apps-search" />
          {q ? <button type="button" onClick={() => setQ('')} className="absolute end-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-sm text-text-muted hover:text-text" aria-label={t('clearSearch')}><X className="size-4" /></button> : null}
        </div>
      </header>

      <div role="tablist" aria-label={t('categories')} className="no-scrollbar -mx-4 mt-6 flex gap-1.5 overflow-x-auto px-4" data-testid="apps-categories">
        {(['all', ...cats] as const).map((c) => (
          <button key={c} type="button" role="tab" aria-selected={cat === c} onClick={() => setCat(c)}
            className={cn('h-9 shrink-0 rounded-sm px-3 t-label transition-colors', cat === c ? 'bg-surface-3 text-text ring-1 ring-text/30' : 'bg-surface-2 text-text-muted hover:text-text')}
            data-testid={`apps-cat-${c}`}>
            {c === 'all' ? t('all') : t(`category.${c}`)}
            <span className="ms-1.5 font-mono text-[11px] text-text-muted">{c === 'all' ? miniApps.length : miniApps.filter((a) => a.category === c).length}</span>
          </button>
        ))}
      </div>

      {cat === 'all' && !query && (
        <section className="mt-8" aria-labelledby="apps-featured">
          <h2 id="apps-featured" className="mb-3 t-label text-text-muted">{t(global ? 'featuredGlobal' : 'featured')}</h2>
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {featured.slice(0, 4).map((a) => <li key={a.slug}><AppCard app={a} /></li>)}
          </ul>
        </section>
      )}

      <section className="mt-8" aria-labelledby="apps-all">
        <h2 id="apps-all" className="mb-3 t-label text-text-muted">
          {cat === 'all' ? t('allApps') : t(`category.${cat}`)} <span className="font-mono">({list.length})</span>
        </h2>
        {list.length ? (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" data-testid="apps-grid">
            {list.map((a) => <li key={a.slug}><AppCard app={a} /></li>)}
          </ul>
        ) : (
          <EmptyState title={t('noResults', { q })} description={t('noResultsBody')} action={<Button variant="outline" onClick={() => { setQ(''); setCat('all'); }}>{t('reset')}</Button>} />
        )}
      </section>
      <p className="sr-only" aria-live="polite">{t('resultsCount', { n: list.length })}</p>
    </div>
  );
}
