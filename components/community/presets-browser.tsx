'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import { Search, X } from 'lucide-react';
import { Tabs } from '@/components/ui/tabs';
import { Segmented } from '@/components/ui/controls';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { presetCategories, type PresetCategory } from '@/lib/catalog/presets';
import { duration, ease } from '@/lib/motion';
import { fmtNumber, l10n } from '@/lib/utils';
import { PRESETS_PAGE_SIZE } from './constants';
import { PresetCard } from './preset-card';
import { PresetDialog } from './preset-dialog';
import type { PublicPreset } from './preset-types';

type Cat = 'all' | PresetCategory;
type Kind = 'all' | 'video' | 'image';
type Sort = 'popular' | 'new';

export function PresetsBrowser({ presets, initial }: { presets: PublicPreset[]; initial: { category: Cat; kind: Kind; sort: Sort; q: string; preset?: string } }) {
  const t = useTranslations('presets');
  const tc = useTranslations('common');
  const locale = useLocale();
  const [cat, setCat] = React.useState<Cat>(initial.category);
  const [kind, setKind] = React.useState<Kind>(initial.kind);
  const [sort, setSort] = React.useState<Sort>(initial.sort);
  const [q, setQ] = React.useState(initial.q);
  const [limit, setLimit] = React.useState(PRESETS_PAGE_SIZE);
  const [openId, setOpenId] = React.useState<string | undefined>(initial.preset);

  const catLabel = React.useCallback((c: PresetCategory) => l10n(presetCategories.find((x) => x.id === c)?.name, locale), [locale]);

  const query = q.trim().toLowerCase();
  const filtered = React.useMemo(() => {
    const list = presets.filter((p) =>
      (cat === 'all' || p.category === cat) &&
      (kind === 'all' || p.kind === kind) &&
      (!query || p.name.en.toLowerCase().includes(query) || p.name.ar.includes(query) || p.description.en.toLowerCase().includes(query) || p.description.ar.includes(query)),
    );
    return list.sort((a, b) => (sort === 'new' ? Number(b.isNew) - Number(a.isNew) || a.order - b.order : b.popularity - a.popularity));
  }, [presets, cat, kind, query, sort]);

  const counts = React.useMemo(() => {
    const m = new Map<Cat, number>([['all', 0]]);
    for (const p of presets) {
      if (kind !== 'all' && p.kind !== kind) continue;
      m.set('all', (m.get('all') ?? 0) + 1);
      m.set(p.category, (m.get(p.category) ?? 0) + 1);
    }
    return m;
  }, [presets, kind]);

  // Reset paging when filters change.
  React.useEffect(() => setLimit(PRESETS_PAGE_SIZE), [cat, kind, sort, query]);

  // Shareable URL (?category=&kind=&sort=&q=&preset=) without a server round-trip.
  React.useEffect(() => {
    const p = new URLSearchParams();
    if (cat !== 'all') p.set('category', cat);
    if (kind !== 'all') p.set('kind', kind);
    if (sort !== 'popular') p.set('sort', sort);
    if (query) p.set('q', query);
    if (openId) p.set('preset', openId);
    const s = p.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${s ? `?${s}` : ''}`);
  }, [cat, kind, sort, query, openId]);

  const open = openId ? presets.find((p) => p.id === openId) ?? null : null;
  const visible = filtered.slice(0, limit);
  const reset = () => { setCat('all'); setKind('all'); setQ(''); };

  return (
    <section aria-label={t('browserLabel')}>
      <Tabs
        value={cat}
        onChange={setCat}
        layoutId="preset-cats"
        items={[
          { value: 'all' as Cat, label: tc('all'), count: counts.get('all') ?? 0 },
          ...presetCategories.map((c) => ({ value: c.id as Cat, label: l10n(c.name, locale), count: counts.get(c.id) ?? 0 })),
        ]}
      />
      <div className="flex flex-col gap-3 py-4 md:flex-row md:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden />
          <Input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            className="h-10 ps-9 pe-9 [&::-webkit-search-cancel-button]:hidden"
            data-testid="presets-search"
          />
          {q ? (
            <button type="button" onClick={() => setQ('')} aria-label={t('clearSearch')} className="absolute end-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-sm text-text-muted hover:bg-surface-3 hover:text-text">
              <X className="size-4" />
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            ariaLabel={t('kindFilter')}
            value={kind}
            onChange={setKind}
            layoutId="preset-kind"
            className="flex-nowrap"
            options={[{ value: 'all', label: tc('all') }, { value: 'video', label: tc('video') }, { value: 'image', label: tc('image') }]}
          />
          <Segmented
            ariaLabel={tc('sortBy')}
            value={sort}
            onChange={setSort}
            layoutId="preset-sort"
            className="flex-nowrap"
            options={[{ value: 'popular', label: t('popular') }, { value: 'new', label: tc('new') }]}
          />
        </div>
      </div>
      <p className="pb-3 t-caption text-text-muted" aria-live="polite">{t('count', { count: filtered.length, n: fmtNumber(filtered.length, locale) })}</p>

      {filtered.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyBody')} action={<Button onClick={reset}>{t('clearFilters')}</Button>} />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-6" data-testid="presets-grid">
            {visible.map((p, i) => (
              <motion.li
                key={p.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0, transition: { duration: duration.base, ease: ease.brand, delay: Math.min(i % PRESETS_PAGE_SIZE, 12) * 0.015 } }}
              >
                <PresetCard preset={p} categoryLabel={catLabel(p.category)} onOpen={(x) => setOpenId(x.id)} />
              </motion.li>
            ))}
        </ul>
      )}

      {filtered.length > limit ? (
        <div className="flex flex-col items-center gap-2 py-10">
          <Button variant="secondary" size="lg" onClick={() => setLimit((l) => l + PRESETS_PAGE_SIZE)} data-testid="presets-load-more">{tc('loadMore')}</Button>
          <p className="t-caption text-text-muted">{t('showing', { shown: fmtNumber(visible.length, locale), total: fmtNumber(filtered.length, locale) })}</p>
        </div>
      ) : null}

      <PresetDialog preset={open} categoryLabel={open ? catLabel(open.category) : ''} onOpenChange={(o) => { if (!o) setOpenId(undefined); }} />
    </section>
  );
}
