'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { LayoutGrid, List as ListIcon, Search } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/controls';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/card';
import { HistoryList } from '@/components/studio/results-panel';
import { videoActions } from '@/components/studio/result-card';
import { useGenerations } from '@/lib/api/hooks';

import { useSessionState } from '@/lib/use-session-state';
/** All generations / My favourites for the Marketing Studio (mstudio.* jobs only). */
export function MarketingGenerations({ favorites = false }: { favorites?: boolean }) {
  const t = useTranslations('mstudio');
  const [q, setQ] = React.useState('');
  const [dq, setDq] = React.useState('');
  const [view, setView] = useSessionState<'grid' | 'list'>('view', 'grid');
  const [status, setStatus] = useSessionState<'all' | 'succeeded' | 'running' | 'failed'>('status', 'all');
  React.useEffect(() => { const x = setTimeout(() => setDq(q), 250); return () => clearTimeout(x); }, [q]);
  const list = useGenerations({ toolPrefix: 'mstudio', favorite: favorites || undefined, q: dq || undefined, status: status === 'all' || status === 'running' ? undefined : status, limit: 120 });
  const items = (list.data?.items ?? []).filter((g) => status !== 'running' || g.status === 'running' || g.status === 'queued');

  return (
    <div className="mx-auto w-full max-w-[1280px] px-3 py-6 sm:px-6 lg:py-8">
      <header className="mb-5 flex flex-col gap-1">
        <h1 className="t-display-l">{favorites ? t('nav.favorites') : t('nav.generations')}</h1>
        <p className="t-body text-text-muted">{favorites ? t('generations.favBody') : t('generations.body')}</p>
      </header>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('generations.search')} aria-label={t('generations.search')} className="ps-9" data-testid="ms-gen-search" />
        </div>
        <Segmented value={status} onChange={setStatus} ariaLabel={t('generations.status')} size="sm"
          options={(['all', 'succeeded', 'running', 'failed'] as const).map((s) => ({ value: s, label: t(`generations.statuses.${s}`) }))} />
        <Segmented size="sm" value={view} onChange={setView} ariaLabel={t('generations.view')}
          options={[{ value: 'grid', label: <LayoutGrid className="size-4" aria-label={t('generations.grid')} /> }, { value: 'list', label: <ListIcon className="size-4" aria-label={t('generations.list')} /> }]} />
      </div>
      {list.isLoading ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5] rounded-md" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState title={favorites ? t('generations.favEmpty') : t('generations.empty')} description={favorites ? t('generations.favEmptyBody') : t('generations.emptyBody')}
          action={<Button asChild variant="secondary"><Link href="/app/marketing">{t('generations.createAd')}</Link></Button>} />
      ) : (
        <HistoryList items={items} view={view} zoom={4} actions={videoActions} />
      )}
    </div>
  );
}
