'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import { AlertTriangle, Ban, CheckCircle2, ChevronLeft, ChevronRight, Expand, Music, Search, SlidersHorizontal } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Progress, Select } from '@/components/ui/controls';
import { Skeleton } from '@/components/ui/card';
import { StillThumb } from '@/components/ui/still-thumb';
import { EmptyState } from '@/components/ui/empty-state';
import { Credits } from '@/components/ui/spark';
import { PageHeader } from '@/components/library/page-header';
import { Dots, Lightbox, audioActions, genCaption, imageActions, videoActions } from '@/components/studio/result-card';
import { api } from '@/lib/api/client';
import { useGenerationActions, useMe } from '@/lib/api/hooks';
import { hiddenSection, staffOnlySection } from '@/config/availability';
import { useHistory, type HistoryFilters } from '@/lib/api/library';
import { models, getModel } from '@/lib/catalog/models';
import { cn, fmtDate, fmtRelative } from '@/lib/utils';
import type { Generation } from '@/lib/types';

const TOOL_PREFIXES = ['image', 'video', 'audio', 'edit', 'mstudio', 'film', 'apps', 'characters'] as const;
const STATUSES = ['queued', 'running', 'succeeded', 'failed', 'canceled'] as const;
const PAGE_SIZES = [20, 50, 100];

function useDebounced<T>(v: T, ms = 250) {
  const [d, setD] = React.useState(v);
  React.useEffect(() => { const id = setTimeout(() => setD(v), ms); return () => clearTimeout(id); }, [v, ms]);
  return d;
}

export function studioHrefFor(g: Generation) {
  const p = (g.tool ?? '').split('.')[0];
  const q = g.prompt ? `?prompt=${encodeURIComponent(g.prompt)}` : '';
  if (p === 'video') return `/app/video${q}`;
  if (p === 'audio') return `/app/audio${q}`;
  if (p === 'edit') return '/app/edit';
  // Marketing and Film Studio are staff-only for now: a customer's ad opens Product Ad, a film the history
  if (p === 'mstudio') return staffOnlySection('/app/marketing') ? '/app/apps/product-ad' : '/app/marketing';
  if (p === 'film') return staffOnlySection('/app/film') ? '/app/history' : '/app/film';
  if (p === 'apps') return '/app/apps';
  if (p === 'characters') return '/app/characters';
  return `/app/image${q}`;
}
export function actionsFor(g: Generation) {
  const k = g.outputs[0]?.kind;
  return k === 'video' ? videoActions : k === 'audio' ? audioActions : imageActions;
}

export function HistoryView() {
  const t = useTranslations('history');
  const sp = useSearchParams();
  const [query, setQuery] = React.useState('');
  const [tool, setTool] = React.useState('any');
  const me = useMe().data;
  const [model, setModel] = React.useState('any');
  const [status, setStatus] = React.useState(STATUSES.includes(sp.get('status') as never) ? sp.get('status')! : 'any');
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [limit, setLimit] = React.useState(20);
  const [page, setPage] = React.useState(0);
  const [showFilters, setShowFilters] = React.useState(false);
  const [open, setOpen] = React.useState<Generation | null>(null);
  const q = useDebounced(query);

  const filters: HistoryFilters = {
    toolPrefix: tool !== 'any' ? `${tool}.` : undefined, model: model !== 'any' ? model : undefined, status: status !== 'any' ? status : undefined,
    q: q.trim() || undefined, from: from || undefined, to: to || undefined, limit, offset: page * limit,
  };
  const key = JSON.stringify({ ...filters, offset: 0 });
  React.useEffect(() => setPage(0), [key]);
  const list = useHistory(filters);
  const items = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / limit));

  // ?open=<id> (from Assets / Home / notifications) → open the lightbox
  const openParam = sp.get('open');
  React.useEffect(() => {
    if (!openParam) return;
    let alive = true;
    api<{ generation: Generation }>(`/api/generations/${openParam}`)
      .then((r) => { if (alive && r.generation.status === 'succeeded' && r.generation.outputs.length) setOpen(r.generation); })
      .catch(() => toast.error(t('notFound')));
    return () => { alive = false; };
  }, [openParam, t]);
  // keep the open item fresh (favourite / publish toggles)
  const openFresh = open ? items.find((g) => g.id === open.id) ?? open : null;

  const isAdmin = me?.user.role === 'admin';
  const active = tool !== 'any' || model !== 'any' || status !== 'any' || !!from || !!to || !!q.trim();
  const clear = () => { setTool('any'); setModel('any'); setStatus('any'); setFrom(''); setTo(''); setQuery(''); };
  const selects = (
    <>
      <Select ariaLabel={t('filters.tool')} value={tool} onValueChange={setTool} className="sm:w-40"
        options={[{ value: 'any', label: t('filters.allTools') }, ...TOOL_PREFIXES.filter((p) => !hiddenSection(`/app/${p === 'mstudio' ? 'marketing' : p}`, isAdmin)).map((p) => ({ value: p, label: t(`tools.${p}`) }))]} />
      <Select ariaLabel={t('filters.model')} value={model} onValueChange={setModel} className="sm:w-44"
        options={[{ value: 'any', label: t('filters.allModels') }, ...models.filter((m) => !m.comingSoon).map((m) => ({ value: m.slug, label: m.name }))]} />
      <Select ariaLabel={t('filters.status')} value={status} onValueChange={setStatus} className="sm:w-40"
        options={[{ value: 'any', label: t('filters.allStatuses') }, ...STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))]} />
      <div className="flex items-center gap-2">
        <label className="sr-only" htmlFor="h-from">{t('filters.from')}</label>
        <input id="h-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} title={t('filters.from')} dir="ltr"
          className="h-10 min-w-0 flex-1 rounded-md border border-line bg-surface-2 px-2 font-mono text-[13px] text-text outline-none focus:border-ultra sm:w-36" data-testid="history-from" />
        <span className="text-text-muted" aria-hidden>–</span>
        <label className="sr-only" htmlFor="h-to">{t('filters.to')}</label>
        <input id="h-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} title={t('filters.to')} dir="ltr"
          className="h-10 min-w-0 flex-1 rounded-md border border-line bg-surface-2 px-2 font-mono text-[13px] text-text outline-none focus:border-ultra sm:w-36" data-testid="history-to" />
      </div>
    </>
  );

  return (
    <div className="container-page py-8 md:py-10" data-testid="history-page">
      <PageHeader title={t('title')} subtitle={t('subtitle')} />

      <div className="mt-6 flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
        <div className="relative min-w-0 flex-1 lg:min-w-[220px]">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('filters.search')} aria-label={t('filters.search')}
            className="h-10 w-full rounded-md border border-line bg-surface-2 ps-9 pe-3 t-body text-text outline-none placeholder:text-text-muted focus:border-ultra" data-testid="history-search" />
        </div>
        <div className="hidden flex-wrap gap-2 sm:flex">{selects}</div>
        <Button variant="outline" className="sm:hidden" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)}><SlidersHorizontal />{t('filters.toggle')}</Button>
        {showFilters ? <div className="grid gap-2 sm:hidden">{selects}</div> : null}
        {active ? <Button variant="link" size="sm" onClick={clear}>{t('filters.clear')}</Button> : null}
      </div>

      <div className="mt-5">
        {list.isLoading ? (
          <div className="space-y-2">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : items.length === 0 ? (
          <EmptyState title={active ? t('empty.filtered') : t('empty.title')} description={active ? undefined : t('empty.body')}
            action={active ? <Button variant="secondary" onClick={clear}>{t('filters.clear')}</Button> : <Button asChild variant="secondary"><Link href="/app/image">{t('empty.create')}</Link></Button>} />
        ) : (
          <div className={cn(list.isPlaceholderData && 'opacity-60')}>
            {/* desktop table */}
            <div className="hidden overflow-hidden rounded-lg border border-line md:block">
              <table className="w-full table-fixed text-start" data-testid="history-table">
                <thead className="bg-surface-1">
                  <tr className="t-caption text-text-muted">
                    <th scope="col" className="w-20 px-3 py-2.5 text-start font-medium">{t('cols.preview')}</th>
                    <th scope="col" className="px-3 py-2.5 text-start font-medium">{t('cols.prompt')}</th>
                    <th scope="col" className="w-32 px-3 py-2.5 text-start font-medium max-lg:hidden">{t('cols.tool')}</th>
                    <th scope="col" className="w-48 px-3 py-2.5 text-start font-medium">{t('cols.status')}</th>
                    <th scope="col" className="w-20 px-3 py-2.5 text-start font-medium">{t('cols.cost')}</th>
                    <th scope="col" className="w-32 px-3 py-2.5 text-start font-medium max-lg:hidden">{t('cols.date')}</th>
                    <th scope="col" className="w-28 px-3 py-2.5 text-end font-medium"><span className="sr-only">{t('cols.actions')}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((g) => <Row key={g.id} g={g} onOpen={() => setOpen(g)} />)}
                </tbody>
              </table>
            </div>
            {/* mobile list */}
            <ul className="space-y-2 md:hidden" data-testid="history-list">
              {items.map((g) => <MobileRow key={g.id} g={g} onOpen={() => setOpen(g)} />)}
            </ul>
          </div>
        )}
      </div>

      {total > 0 ? (
        <nav className="mt-5 flex flex-wrap items-center justify-between gap-3" aria-label={t('pagination.showing', { from: page * limit + 1, to: Math.min(total, (page + 1) * limit), total })}>
          <p className="t-caption text-text-muted" dir="ltr">{t('pagination.showing', { from: page * limit + 1, to: Math.min(total, (page + 1) * limit), total })}</p>
          <div className="flex items-center gap-2">
            <Select ariaLabel={t('pagination.perPage')} value={String(limit)} onValueChange={(v) => { setLimit(Number(v)); setPage(0); }} className="w-20" options={PAGE_SIZES.map((n) => ({ value: String(n), label: String(n) }))} />
            <Button variant="outline" size="icon" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} aria-label={t('pagination.prev')} data-testid="history-prev"><ChevronLeft className="rtl:-scale-x-100" /></Button>
            <span className="min-w-14 text-center font-mono text-[13px] text-text-muted" dir="ltr">{page + 1} / {pages}</span>
            <Button variant="outline" size="icon" onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1} aria-label={t('pagination.next')} data-testid="history-next"><ChevronRight className="rtl:-scale-x-100" /></Button>
          </div>
        </nav>
      ) : null}

      <AnimatePresence>
        {openFresh && <Lightbox key="lb" g={openFresh} onClose={() => setOpen(null)} actions={actionsFor(openFresh)} />}
      </AnimatePresence>
    </div>
  );
}

function toolLabel(t: ReturnType<typeof useTranslations>, tool: string | undefined) {
  const p = (tool ?? '').split('.')[0];
  return (TOOL_PREFIXES as readonly string[]).includes(p) ? t(`tools.${p}`) : tool ?? '—';
}

function Thumb({ g, onOpen, size = 'size-14' }: { g: Generation; onOpen: () => void; size?: string }) {
  const t = useTranslations('history');
  const o = g.outputs[0];
  const box = cn('relative grid shrink-0 place-items-center overflow-hidden rounded-sm bg-surface-2', size);
  if (g.status === 'succeeded' && o) {
    return (
      <button type="button" onClick={onOpen} className={cn(box, 'group focus-visible:ring-2 focus-visible:ring-ultra')} aria-label={t('open')} data-testid="history-thumb">
        {o.kind === 'audio' ? <Music className="size-5 text-text-muted" /> : <StillThumb kind={o.kind} url={o.url} thumbUrl={o.thumbUrl} className="size-full" />}
        {g.outputs.length > 1 ? <span className="absolute bottom-0.5 end-0.5 rounded-[4px] bg-scrim px-1 font-mono text-[10px] text-bone">{g.outputs.length}</span> : null}
      </button>
    );
  }
  if (g.status === 'queued' || g.status === 'running') return <span className={cn(box, 'animate-shimmer bg-[linear-gradient(110deg,var(--surface-2)_30%,var(--surface-3)_50%,var(--surface-2)_70%)] bg-[length:200%_100%]')} aria-hidden />;
  return <span className={box} aria-hidden>{g.status === 'failed' ? <AlertTriangle className="size-5 text-danger" /> : <Ban className="size-5 text-text-muted" />}</span>;
}

export function StatusCell({ g }: { g: Generation }) {
  const t = useTranslations('history');
  if (g.status === 'queued') return <span className="inline-flex items-center gap-2 t-caption text-text-muted" data-status="queued">{t('status.queued')}<Dots /></span>;
  if (g.status === 'running') return (
    <span className="flex flex-col gap-1.5" data-status="running">
      <span className="t-caption text-text" dir="ltr">{t('status.running')} <span className="font-mono">{g.progress}%</span></span>
      <Progress value={g.progress} className="w-full max-w-36" />
    </span>
  );
  if (g.status === 'succeeded') return <span className="inline-flex items-center gap-1.5 t-caption text-success" data-status="succeeded"><CheckCircle2 className="size-3.5" />{t('status.succeeded')}</span>;
  if (g.status === 'failed') return (
    <span className="flex flex-col gap-0.5" data-status="failed">
      <span className="inline-flex items-center gap-1.5 t-caption text-danger"><AlertTriangle className="size-3.5" />{t('status.failed')}</span>
      <span className="t-caption text-text-muted">{t('refunded', { n: g.cost })}</span>
    </span>
  );
  return (
    <span className="flex flex-col gap-0.5" data-status="canceled">
      <span className="inline-flex items-center gap-1.5 t-caption text-text-muted"><Ban className="size-3.5" />{t('status.canceled')}</span>
      {g.refunded !== false ? <span className="t-caption text-text-muted">{t('refunded', { n: g.cost })}</span> : null}
    </span>
  );
}

function RowActions({ g, onOpen }: { g: Generation; onOpen: () => void }) {
  const t = useTranslations('history');
  const { cancel } = useGenerationActions();
  if (g.status === 'queued' || g.status === 'running') {
    return (
      <Button variant="outline" size="sm" aria-label={t('cancelAria')} disabled={cancel.isPending}
        onClick={() => cancel.mutate(g.id, { onSuccess: () => toast.success(t('canceled', { n: g.cost })) })} data-testid="history-cancel">{t('cancel')}</Button>
    );
  }
  if (g.status === 'succeeded' && g.outputs.length) {
    return <Button variant="ghost" size="icon-sm" onClick={onOpen} aria-label={t('open')}><Expand /></Button>;
  }
  return <Button asChild variant="ghost" size="sm"><Link href={studioHrefFor(g)}>{t('openStudio')}</Link></Button>;
}

function Row({ g, onOpen }: { g: Generation; onOpen: () => void }) {
  const t = useTranslations('history');
  const locale = useLocale();
  return (
    <tr className="border-t border-line align-middle hover:bg-surface-1/60" data-testid="history-row" data-status={g.status}>
      <td className="px-3 py-2.5"><Thumb g={g} onOpen={onOpen} /></td>
      <td className="px-3 py-2.5">
        <p className={cn('[unicode-bidi:plaintext] rtl:text-right', 'line-clamp-2 t-body', g.prompt ? 'text-text' : 'text-text-muted')}>{g.prompt || t('noPrompt')}</p>
        <p className="mt-0.5 truncate t-caption text-text-muted">{genCaption(g)}<span className="lg:hidden"> · {toolLabel(t, g.tool)}</span></p>
      </td>
      <td className="px-3 py-2.5 t-caption text-text-muted max-lg:hidden">{toolLabel(t, g.tool)}<span className="block truncate">{getModel(g.model)?.name ?? g.model}</span></td>
      <td className="px-3 py-2.5"><StatusCell g={g} /></td>
      <td className="px-3 py-2.5"><Credits value={g.cost} className={cn(g.status === 'failed' || g.status === 'canceled' ? 'text-text-muted line-through' : 'text-ember-ink')} /></td>
      <td className="px-3 py-2.5 t-caption text-text-muted max-lg:hidden" title={fmtDate(g.createdAt, locale, { dateStyle: 'medium', timeStyle: 'short' })}>{fmtRelative(g.createdAt, locale)}</td>
      <td className="px-3 py-2.5 text-end"><RowActions g={g} onOpen={onOpen} /></td>
    </tr>
  );
}

function MobileRow({ g, onOpen }: { g: Generation; onOpen: () => void }) {
  const t = useTranslations('history');
  const locale = useLocale();
  return (
    <li className="flex gap-3 rounded-lg border border-line bg-surface-1 p-3" data-testid="history-row" data-status={g.status}>
      <Thumb g={g} onOpen={onOpen} size="size-16" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className={cn('[unicode-bidi:plaintext] rtl:text-right', 'line-clamp-2 t-body', g.prompt ? 'text-text' : 'text-text-muted')}>{g.prompt || t('noPrompt')}</p>
        <p className="truncate t-caption text-text-muted">{toolLabel(t, g.tool)} · {genCaption(g)} · {fmtRelative(g.createdAt, locale)}</p>
        <div className="flex items-center justify-between gap-2">
          <StatusCell g={g} />
          <span className="flex items-center gap-2">
            <Credits value={g.cost} className={cn(g.status === 'failed' || g.status === 'canceled' ? 'text-text-muted line-through' : 'text-ember-ink')} />
            <RowActions g={g} onOpen={onOpen} />
          </span>
        </div>
      </div>
    </li>
  );
}
