'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AnimatePresence } from 'motion/react';
import { LayoutGrid, List as ListIcon } from 'lucide-react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { Tabs } from '@/components/ui/tabs';
import { Segmented, Slider } from '@/components/ui/controls';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { MediaTile } from '@/components/media/media-tile';
import { useExplore, useGenerations, type GenerationFilters } from '@/lib/api/hooks';
import { Link } from '@/i18n/navigation';
import { cn, fmtRelative } from '@/lib/utils';
import type { Generation } from '@/lib/types';
import { FailedTile, Lightbox, PendingTile, ResultActions, StatusLine, genCaption, type ResultAction } from './result-card';

import { useSessionState } from '@/lib/use-session-state';
export interface HowStep { title: string; body: string }

/** Three-step "How it works" block used in empty states and the How-it-works tab. */
export function HowItWorks({ steps, className }: { steps: HowStep[]; className?: string }) {
  return (
    <ol className={cn('grid gap-3 sm:grid-cols-3', className)} data-testid="how-it-works">
      {steps.map((s, i) => (
        // a CSS rise-in (no JS animation to wait for): the block paints with the first frame
        <li key={i} style={{ animationDelay: `${i * 60}ms` }}
          className="rounded-lg border border-line bg-surface-1 p-4 motion-safe:animate-[rise-in_.24s_ease-out_both]">
          <span className="grid size-8 place-items-center rounded-full bg-surface-3 font-mono text-[13px] text-text">{i + 1}</span>
          <h3 className="mt-3 text-[15px] font-semibold text-text">{s.title}</h3>
          <p className="mt-1 t-body text-text-muted">{s.body}</p>
        </li>
      ))}
    </ol>
  );
}

type Tab = 'history' | 'how' | 'community';

/**
 * Right-hand results area for any studio. History (own generations filtered by tool prefix),
 * How it works, Community (public feed for the same kind). List/Grid + zoom slider.
 */
export function ResultsPanel({ filters, actions, how, communityKind, onRerun, emptyTitle, ratioOf, extraTabs }: {
  filters: GenerationFilters;
  actions: ResultAction[];
  how: HowStep[];
  communityKind?: 'image' | 'video' | 'audio';
  onRerun?: (g: Generation) => void;
  emptyTitle?: string;
  ratioOf?: (g: Generation) => string;
  extraTabs?: { value: string; label: string; content: React.ReactNode }[];
}) {
  const t = useTranslations('studio');
  const [tab, setTab] = useSessionState<string>('tab', 'history');
  const [view, setView] = useSessionState<'grid' | 'list'>('view', 'grid');
  const [zoom, setZoom] = useSessionState('zoom', 3);
  const q = useGenerations({ limit: 60, ...filters });
  const items = q.data?.items ?? [];

  const tabs = [
    { value: 'history', label: t('tabs.history'), count: q.data?.total },
    { value: 'how', label: t('tabs.how') },
    ...(communityKind ? [{ value: 'community', label: t('tabs.community') }] : []),
    ...(extraTabs ?? []).map((x) => ({ value: x.value, label: x.label })),
  ];

  return (
    <section className="flex min-h-0 flex-col" aria-label={t('results')} data-testid="results-panel">
      <div className="flex items-center justify-between gap-2">
        <Tabs value={tab} onChange={setTab} items={tabs} className="min-w-0 flex-1" size="sm" />
        {tab === 'history' && (
          <div className="flex shrink-0 items-center gap-2 border-b border-line pb-1">
            {view === 'grid' && (
              <Slider className="hidden w-24 md:flex" min={2} max={5} step={1} value={[7 - zoom]} onValueChange={([v]) => setZoom(7 - v)} aria-label={t('zoom')} />
            )}
            <Segmented size="sm" value={view} onChange={setView} ariaLabel={t('view')}
              options={[{ value: 'grid', label: <LayoutGrid className="size-4" aria-label={t('grid')} />, title: t('grid') }, { value: 'list', label: <ListIcon className="size-4" aria-label={t('list')} />, title: t('list') }]} />
          </div>
        )}
      </div>

      <div className="mt-4 min-h-0 flex-1">
        {tab === 'history' && (
          q.isLoading ? <ResultsSkeleton zoom={zoom} ratio={skeletonRatio(communityKind)} /> :
          items.length === 0 ? (
            <div className="space-y-6">
              <EmptyState title={emptyTitle ?? t('emptyTitle')} description={t('emptyBody')} />
              <HowItWorks steps={how} />
            </div>
          ) : (
            <HistoryList items={items} view={view} zoom={zoom} actions={actions} onRerun={onRerun} ratioOf={ratioOf} />
          )
        )}
        {tab === 'how' && <HowItWorks steps={how} />}
        {tab === 'community' && communityKind && <CommunityFeed kind={communityKind} />}
        {extraTabs?.find((x) => x.value === tab)?.content}
      </div>
    </section>
  );
}

/** Card shape while the first page loads: videos and audio are wide, images square. */
const skeletonRatio = (kind?: 'image' | 'video' | 'audio') => (kind === 'video' || kind === 'audio' ? '16 / 9' : '1 / 1');

/** Placeholders with the same columns, card shape and caption line as the real grid, so nothing jumps when it loads. */
function ResultsSkeleton({ zoom = 3, ratio = '1 / 1' }: { zoom?: number; ratio?: string }) {
  return (
    <div className={cn('grid gap-3', colsClass[zoom] ?? colsClass[3])} data-testid="results-skeleton" aria-hidden>
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i}>
          <Skeleton className="w-full rounded-md" style={{ aspectRatio: ratio }} />
          <Skeleton className="mt-1.5 h-4 w-2/3 rounded-sm" />
        </div>
      ))}
    </div>
  );
}

const colsClass: Record<number, string> = {
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4',
  5: 'grid-cols-3 lg:grid-cols-5',
};

function defaultRatio(g: Generation) {
  const p = g.params as Record<string, unknown>;
  const r = typeof p.aspectRatio === 'string' && p.aspectRatio !== 'auto' ? p.aspectRatio : undefined;
  if (r) return r;
  const o = g.outputs[0];
  if (o?.width && o?.height) return `${o.width}:${o.height}`;
  return g.tool.startsWith('audio') ? '16:9' : '1:1';
}

export function HistoryList({ items, view, zoom, actions, onRerun, ratioOf = defaultRatio }: {
  items: Generation[]; view: 'grid' | 'list'; zoom: number; actions: ResultAction[]; onRerun?: (g: Generation) => void; ratioOf?: (g: Generation) => string;
}) {
  const locale = useLocale();
  const [animate] = useAutoAnimate<HTMLDivElement>({ duration: 200 });
  const box = React.useRef<HTMLDivElement | null>(null);
  const parent = React.useCallback((el: HTMLDivElement | null) => { box.current = el; animate(el); }, [animate]);
  useKeepScrollPlace(box, items);
  const [open, setOpen] = React.useState<{ g: Generation; i: number } | null>(null);
  const onOpen = React.useCallback((g: Generation, i: number) => setOpen({ g, i }), []);

  return (
    <>
      {view === 'grid' ? (
        <div ref={parent} className={cn('grid gap-3', colsClass[zoom] ?? colsClass[3])} data-testid="results-grid">
          {items.flatMap((g, gi) => tilesOf(g).map((o, i) => (
            <GridCell key={`${g.id}-${i}`} g={g} index={i} ratio={ratioOf(g)} actions={actions} onRerun={onRerun} onOpen={onOpen} priority={gi < 2} />
          )))}
        </div>
      ) : (
        <div ref={parent} className="flex flex-col gap-4" data-testid="results-list">
          {items.map((g) => (
            <article key={g.id} className="rounded-lg border border-line bg-surface-1 p-3" data-testid="result-row" data-status={g.status} data-gen-id={g.id}>
              <header className="mb-2 flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 t-body text-text">{g.prompt || '—'}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 t-caption text-text-muted">
                    <span>{genCaption(g)}</span><span aria-hidden>·</span><span>{fmtRelative(g.createdAt, locale)}</span>
                    <StatusLine g={g} />
                  </p>
                </div>
                {g.status === 'succeeded' && <ResultActions g={g} actions={actions} onRerun={onRerun} />}
              </header>
              <div className={cn('grid gap-2', g.outputs.length > 1 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1 sm:max-w-md')}>
                {tilesOf(g).map((o, i) => (
                  <Tile key={i} g={g} index={i} ratio={ratioOf(g)} onOpen={onOpen} />
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
      <AnimatePresence>
        {open && <Lightbox key="lb" g={open.g} index={open.i} onClose={() => setOpen(null)} actions={actions} />}
      </AnimatePresence>
    </>
  );
}

/** Pending/failed generations render as one tile; succeeded render one tile per output. */
function tilesOf(g: Generation): (Generation['outputs'][number] | null)[] {
  if (g.status !== 'succeeded' || g.outputs.length === 0) {
    const p = g.params as Record<string, unknown>;
    const n = Math.max(1, Math.min(4, Number(p.count ?? p.numImages ?? p.outputs ?? 1)));
    return g.status === 'succeeded' ? [null] : Array.from({ length: g.status === 'failed' || g.status === 'canceled' ? 1 : n }, () => null);
  }
  return g.outputs;
}

/** Memoized: a card re-renders only when its own generation object changes (stable thanks to stableSignedUrls). */
const Tile = React.memo(function Tile({ g, index, ratio, onOpen, priority }: { g: Generation; index: number; ratio: string; onOpen: (g: Generation, i: number) => void; priority?: boolean }) {
  const t = useTranslations('studio');
  if (g.status === 'queued' || g.status === 'running') return <PendingTile g={g} ratio={ratio} />;
  if (g.status === 'failed' || g.status === 'canceled') return <FailedTile g={g} ratio={ratio} />;
  const o = g.outputs[index];
  if (!o) return null;
  return (
    <button type="button" onClick={() => onOpen(g, index)} className="block w-full text-start" aria-label={t('actions.expand')} data-testid="result-tile">
      <MediaTile kind={o.kind} src={o.url} poster={o.thumbUrl} {...sizeOf(o, ratio)} hasAudio={o.hasAudio} reveal={isFresh(g)} priority={priority && o.kind === 'image'} />
    </button>
  );
});

/** The tile's box: the file's own size, else the requested ratio (a box with no size would collapse and the grid would jump). */
export function sizeOf(o: { width?: number; height?: number }, ratio: string): { width: number; height: number } {
  if (o.width && o.height) return { width: o.width, height: o.height };
  const [a, b] = ratio.split(':').map(Number);
  return a > 0 && b > 0 ? { width: a, height: b } : { width: 1, height: 1 };
}

/**
 * A new generation is added as one card at the top. If the viewer has scrolled down, the cards they are looking
 * at must not move: the first visible card is remembered before each change and the page (or the scrolling panel)
 * is moved back by exactly as much as that card moved. At the very top nothing is moved, so the new card shows.
 * (Chrome and Firefox do this by themselves with scroll anchoring; Safari does not.)
 */
function useKeepScrollPlace(ref: React.RefObject<HTMLDivElement | null>, items: Generation[]) {
  const anchor = React.useRef<{ id: string; top: number } | null>(null);
  const firstId = items[0]?.id;
  const measure = React.useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const cells = el.querySelectorAll<HTMLElement>('[data-gen-id]');
    for (const c of cells) {
      const r = c.getBoundingClientRect();
      if (r.bottom > 0) { anchor.current = { id: c.dataset.genId as string, top: r.top }; return; }
    }
    anchor.current = null;
  }, [ref]);
  React.useLayoutEffect(() => {
    const el = ref.current;
    const a = anchor.current;
    if (el && a) {
      const sc = scrollParent(el);
      const scrolled = sc ? sc.scrollTop : window.scrollY;
      const same = el.querySelector<HTMLElement>(`[data-gen-id="${CSS.escape(a.id)}"]`);
      if (same && scrolled > 0) {
        const delta = same.getBoundingClientRect().top - a.top;
        if (Math.abs(delta) > 1) { if (sc) sc.scrollTop += delta; else window.scrollBy(0, delta); }
      }
    }
    measure();
  }, [firstId, ref, measure]);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const target: HTMLElement | Window = scrollParent(el) ?? window;
    const on = () => measure();
    target.addEventListener('scroll', on, { passive: true });
    return () => target.removeEventListener('scroll', on);
  }, [ref, measure]);
}

function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

function isFresh(g: Generation) {
  return !!g.finishedAt && Date.now() - new Date(g.finishedAt).getTime() < 15_000;
}

const GridCell = React.memo(function GridCell({ g, index, ratio, actions, onRerun, onOpen, priority }: { g: Generation; index: number; ratio: string; actions: ResultAction[]; onRerun?: (g: Generation) => void; onOpen: (g: Generation, i: number) => void; priority?: boolean }) {
  const locale = useLocale();
  return (
    <figure className="group relative" data-testid="result-cell" data-status={g.status} data-gen-id={g.id}>
      <Tile g={g} index={index} ratio={ratio} onOpen={onOpen} priority={priority} />
      {g.status === 'succeeded' && (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-end p-1.5 opacity-100 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
          <div className="pointer-events-auto rounded-md bg-ink/80 backdrop-blur">
            <ResultActions g={g} output={g.outputs[index]} actions={actions} onRerun={onRerun} />
          </div>
        </div>
      )}
      <figcaption className="mt-1.5 flex items-center justify-between gap-2 t-caption text-text-muted">
        <span className="truncate">{genCaption(g)}</span>
        <span className="shrink-0">{fmtRelative(g.createdAt, locale)}</span>
      </figcaption>
    </figure>
  );
});

function CommunityFeed({ kind }: { kind: 'image' | 'video' | 'audio' }) {
  const t = useTranslations('studio');
  const q = useExplore({ kind, limit: 18 });
  if (q.isLoading) return <ResultsSkeleton />;
  const items = q.data?.items ?? [];
  if (!items.length) return <EmptyState title={t('communityEmpty')} />;
  return (
    <div className="columns-2 gap-3 lg:columns-3" data-testid="community-feed">
      {items.map((it) => (
        <Link key={it.id} href={`/explore/${it.id}`} className="mb-3 block break-inside-avoid">
          <MediaTile kind={it.kind} src={it.url} poster={it.thumbUrl} width={it.width} height={it.height} />
          <span className="mt-1 block truncate t-caption text-text-muted">@{it.author.username}</span>
        </Link>
      ))}
      <div className="col-span-full pt-2"><Button asChild variant="outline" size="sm"><Link href="/explore">{t('openExplore')}</Link></Button></div>
    </div>
  );
}
