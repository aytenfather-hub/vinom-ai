'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, Segmented } from '@/components/ui/controls';
import { Skeleton } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { activeModels } from '@/lib/catalog/models';
import { useExploreFeed, type ExploreFeedFilters, type ExplorePage } from '@/lib/api/community';
import { fadeUp } from '@/lib/motion';
import { fmtNumber } from '@/lib/utils';
import type { ExploreItem } from '@/lib/types';
import { ExploreCard } from './explore-card';
import { Masonry } from './masonry';

type Kind = 'all' | 'image' | 'video' | 'audio';
type Sort = 'latest' | 'top';

const ratio = (i: ExploreItem) => (i.kind === 'audio' ? 1 : i.height / Math.max(1, i.width));
const keyOf = (i: ExploreItem) => i.id;

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = React.useState(value);
  React.useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

export function ExploreGallery({ initialFilters, initialPage }: { initialFilters: { kind: Kind; model: string; sort: Sort; q: string }; initialPage?: ExplorePage }) {
  const t = useTranslations('explore');
  const tc = useTranslations('common');
  const locale = useLocale();
  const [kind, setKind] = React.useState<Kind>(initialFilters.kind);
  const [model, setModel] = React.useState(initialFilters.model || 'all');
  const [sort, setSort] = React.useState<Sort>(initialFilters.sort);
  const [q, setQ] = React.useState(initialFilters.q);
  const dq = useDebounced(q.trim());

  const filters: ExploreFeedFilters = React.useMemo(
    () => ({ kind: kind === 'all' ? undefined : kind, model: model === 'all' ? undefined : model, sort, q: dq || undefined }),
    [kind, model, sort, dq],
  );
  const isInitial = kind === initialFilters.kind && (model === (initialFilters.model || 'all')) && sort === initialFilters.sort && dq === initialFilters.q.trim();
  const feed = useExploreFeed(filters, isInitial ? initialPage : undefined);
  const items = React.useMemo(() => feed.data?.pages.flatMap((p) => p.items) ?? [], [feed.data]);
  const total = feed.data?.pages[0]?.total ?? 0;

  // Keep the URL shareable without a server round-trip.
  React.useEffect(() => {
    const p = new URLSearchParams();
    if (kind !== 'all') p.set('kind', kind);
    if (model !== 'all') p.set('model', model);
    if (sort !== 'latest') p.set('sort', sort);
    if (dq) p.set('q', dq);
    const s = p.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${s ? `?${s}` : ''}`);
  }, [kind, model, sort, dq]);

  // Infinite scroll: auto "load more" when the sentinel approaches the viewport.
  const sentinel = React.useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed;
  React.useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !isFetchingNextPage) fetchNextPage(); }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const modelOptions = React.useMemo(() => {
    const list = activeModels().filter((m) => kind === 'all' || m.kind === kind).sort((a, b) => a.order - b.order);
    return [{ value: 'all', label: t('allModels') }, ...list.map((m) => ({ value: m.slug, label: m.name }))];
  }, [kind, t]);

  const onKind = (k: Kind) => {
    setKind(k);
    if (model !== 'all' && k !== 'all' && !activeModels().some((m) => m.slug === model && m.kind === k)) setModel('all');
  };
  const hasFilters = kind !== 'all' || model !== 'all' || !!q;
  const reset = () => { setKind('all'); setModel('all'); setQ(''); setSort('latest'); };

  return (
    <section aria-labelledby="explore-feed-title">
      <h2 id="explore-feed-title" className="sr-only">{t('feedTitle')}</h2>
      <div className="z-20 -mx-4 border-b md:sticky md:top-16 border-line bg-ink/85 px-4 py-3 backdrop-blur-md md:-mx-6 md:px-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <Segmented
            ariaLabel={t('kindFilter')}
            value={kind}
            onChange={onKind}
            layoutId="explore-kind"
            className="flex-nowrap self-start"
            options={[
              { value: 'all', label: tc('all') },
              { value: 'image', label: tc('images') },
              { value: 'video', label: tc('videos') },
              { value: 'audio', label: tc('audio') },
            ]}
          />
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden />
            <Input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('searchPlaceholder')}
              aria-label={t('searchPlaceholder')}
              className="h-10 ps-9 pe-9 [&::-webkit-search-cancel-button]:hidden"
              data-testid="explore-search"
            />
            {q ? (
              <button type="button" onClick={() => setQ('')} aria-label={t('clearSearch')} className="absolute end-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-sm text-text-muted hover:bg-surface-3 hover:text-text">
                <X className="size-4" />
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Select ariaLabel={t('modelFilter')} value={model} onValueChange={setModel} options={modelOptions} className="w-full min-w-0 sm:w-48" />
            <Segmented
              ariaLabel={tc('sortBy')}
              value={sort}
              onChange={setSort}
              layoutId="explore-sort"
              className="shrink-0 flex-nowrap"
              options={[{ value: 'latest', label: tc('latest') }, { value: 'top', label: t('top') }]}
            />
          </div>
        </div>
      </div>

      <div className="flex min-h-12 items-center justify-between gap-3 py-3">
        <p className="t-caption text-text-muted" aria-live="polite">
          {feed.isPending ? tc('loading') : t('count', { n: fmtNumber(total, locale), count: total })}
        </p>
        {hasFilters ? <Button variant="ghost" size="sm" onClick={reset}>{t('clearFilters')}</Button> : null}
      </div>

      {feed.isPending ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4" aria-busy>
          {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className={i % 3 === 0 ? 'aspect-[3/4] rounded-md' : 'aspect-square rounded-md'} />)}
        </div>
      ) : feed.isError ? (
        <EmptyState icon="error" title={tc('error')} action={<Button onClick={() => feed.refetch()}>{tc('retry')}</Button>} />
      ) : items.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyBody')} action={<Button onClick={reset}>{t('clearFilters')}</Button>} />
      ) : (
        <motion.div key={JSON.stringify(filters)} variants={fadeUp} initial="hidden" animate="show">
          <Masonry items={items} getRatio={ratio} getKey={keyOf} render={(item, i) => <ExploreCard item={item} priority={i < 4} />} />
        </motion.div>
      )}

      <div ref={sentinel} aria-hidden className="h-px" />
      {hasNextPage ? (
        <div className="flex justify-center py-8">
          <Button variant="secondary" size="lg" onClick={() => fetchNextPage()} disabled={isFetchingNextPage} data-testid="explore-load-more">
            {isFetchingNextPage ? tc('loading') : tc('loadMore')}
          </Button>
        </div>
      ) : items.length > 0 ? (
        <p className="py-10 text-center t-caption text-text-muted">{t('endOfFeed')}</p>
      ) : null}
    </section>
  );
}
