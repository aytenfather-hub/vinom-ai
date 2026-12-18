'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AudioLines, RotateCcw, Undo2 } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Credits } from '@/components/ui/spark';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { GenArt } from '@/components/media/gen-art';
import { useAdmin, useAdminAction, type AdminGeneration, type Paged } from '@/lib/api/admin';
import { getModel } from '@/lib/catalog/models';
import type { LedgerEntry } from '@/lib/types';
import { cn } from '@/lib/utils';
import { DataTable, DateInput, ErrorState, FilterSelect, Mono, PageHeader, Pagination, ReasonDialog, SearchInput, StatusBadge, Toolbar, When, usd, type Column } from './kit';
import { UserCell } from './users';
import { useSystemText } from '@/lib/i18n/system-text';

type T = ReturnType<typeof useTranslations>;

export function GenThumb({ gen, className }: { gen: AdminGeneration; className?: string }) {
  const o = gen.outputs[0];
  const src = o?.thumbUrl ?? (o?.kind === 'image' ? o.url : undefined);
  return (
    <span className={cn('relative block size-11 shrink-0 overflow-hidden rounded-sm bg-surface-2', className)}>
      {src ? <img src={src} alt="" loading="lazy" className="size-full object-cover" /> : o?.kind === 'audio' ? <span className="grid size-full place-items-center text-text-muted"><AudioLines className="size-4" /></span> : <GenArt seed={gen.id} className="size-full" rounded={false} />}
    </span>
  );
}

export const modelName = (slug: string) => getModel(slug)?.name ?? slug;

export function generationColumns(t: T, locale: string, showUser = true): Column<AdminGeneration>[] {
  return [
    { key: 'item', header: t('col.item'), cell: (g) => (
      <span className="flex min-w-0 items-center gap-2.5">
        <GenThumb gen={g} />
        <span className="min-w-0">
          <span className="line-clamp-1 max-w-[280px] t-label text-text">{g.prompt || g.tool}</span>
          <Mono>{g.tool}</Mono>
        </span>
      </span>
    ) },
    ...(showUser ? [{ key: 'user', header: t('col.user'), cell: (g: AdminGeneration) => <UserCell name={g.author.displayName} sub={`@${g.author.username}`} seed={g.author.avatarSeed} /> }] : []),
    { key: 'model', header: t('col.model'), cell: (g) => <span className="whitespace-nowrap">{modelName(g.model)}</span> },
    { key: 'status', header: t('col.status'), cell: (g) => <span className="flex items-center gap-1"><StatusBadge status={g.status} />{g.refunded && g.status === 'succeeded' ? <StatusBadge status="refunded" /> : null}</span> },
    { key: 'cost', header: t('col.cost'), cell: (g) => <Credits value={g.cost} className="t-credits" /> },
    { key: 'provider', header: t('col.providerCost'), cell: (g) => <span className="font-mono text-[13px] text-text-muted">{usd(g.status === 'succeeded' ? g.providerUsd : 0, locale, 3)}</span> },
    { key: 'date', header: t('col.created'), cell: (g) => <When iso={g.createdAt} relative /> },
  ];
}

export function GenerationDialog({ gen, onOpenChange }: { gen: AdminGeneration | null; onOpenChange: (v: boolean) => void }) {
  const t = useTranslations('admin.generations');
  const sys = useSystemText();
  const tc = useTranslations('admin.common');
  const locale = useLocale();
  const detail = useAdmin<{ generation: AdminGeneration; ledger: LedgerEntry[] }>(`generations/${gen?.id ?? ''}`, {}, { enabled: !!gen });
  const g = gen && detail.data && detail.data.generation.id === gen.id ? detail.data.generation : gen;
  const [refundOpen, setRefundOpen] = React.useState(false);
  const retry = useAdminAction<void, { generation: AdminGeneration }>(() => ({ path: `generations/${gen!.id}`, body: { action: 'retry' } }), {
    success: (r) => t('retried', { cost: r.generation.cost }),
  });
  const refund = useAdminAction<string>((reason) => ({ path: `generations/${gen!.id}`, body: { action: 'refund', reason } }), { success: t('refunded') });
  const cancel = useAdminAction<void>(() => ({ path: `generations/${gen!.id}`, body: { action: 'cancel' } }), { success: t('canceled') });
  const o = g?.outputs[0];
  return (
    <Dialog open={!!gen} onOpenChange={onOpenChange}>
      <DialogContent size="lg" data-testid="admin-generation-dialog">
        {g ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">{t('detail')} <StatusBadge status={g.status} />{g.refunded ? <StatusBadge status="refunded" /> : null}</DialogTitle>
              <Mono>{g.id}</Mono>
            </DialogHeader>
            <DialogBody className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="overflow-hidden rounded-md bg-surface-2">
                {o?.kind === 'video' ? <video src={o.url} poster={o.thumbUrl} controls muted playsInline className="aspect-video w-full object-contain" />
                  : o?.kind === 'audio' ? <div className="p-4"><audio src={o.url} controls className="w-full" /></div>
                  : o ? <img src={o.url} alt="" className="max-h-[360px] w-full object-contain" />
                  : <GenArt seed={g.id} className="aspect-video w-full" rounded={false}><span className="absolute inset-0 grid place-items-center t-label text-text" lang={g.error ? 'en' : undefined} dir={g.error ? 'ltr' : undefined}>{g.error ?? t('noOutput')}</span></GenArt>}
              </div>
              <dl className="grid content-start gap-2 t-caption">
                <Row k={t('col.user')} v={<Link href={`/admin/users/${g.userId}`} className="hover:underline">{g.author.displayName}</Link>} />
                <Row k={t('col.model')} v={modelName(g.model)} />
                <Row k={t('tool')} v={<Mono>{g.tool}</Mono>} />
                <Row k={t('col.cost')} v={<Credits value={g.cost} />} />
                <Row k={t('col.providerCost')} v={<span className="font-mono">{usd(g.providerUsd, locale, 3)}</span>} />
                <Row k={t('provider')} v={g.provider} />
                <Row k={t('col.created')} v={<When iso={g.createdAt} />} />
                {g.error ? <Row k={t('error')} v={<span className="text-danger" lang="en" dir="ltr">{g.error}</span>} /> : null}
                <div className="mt-1">
                  <dt className="mb-1 text-text-muted">{t('prompt')}</dt>
                  <dd className="rounded-sm bg-surface-2 p-2 t-body">{g.prompt || '—'}</dd>
                </div>
                <div>
                  <dt className="mb-1 text-text-muted">{t('params')}</dt>
                  <dd><pre className="max-h-32 overflow-auto rounded-sm bg-surface-2 p-2 font-mono text-[11px] text-text-muted" dir="ltr">{JSON.stringify(g.params, null, 1)}</pre></dd>
                </div>
                {detail.data?.ledger.length ? (
                  <div>
                    <dt className="mb-1 text-text-muted">{t('ledger')}</dt>
                    <dd className="flex flex-col gap-1">
                      {detail.data.ledger.map((l) => (
                        <span key={l.id} className="flex justify-between gap-2"><span className="truncate">{sys(l.description)}</span><span className={cn('inline-flex items-center gap-0.5 font-mono', l.amount > 0 && 'text-success')} dir="ltr">{l.amount > 0 ? '+' : '−'}<Credits value={Math.abs(l.amount)} /></span></span>
                      ))}
                    </dd>
                  </div>
                ) : null}
              </dl>
            </DialogBody>
            <DialogFooter>
              {g.status === 'failed' || g.status === 'canceled' ? (
                <Button variant="secondary" disabled={retry.isPending} onClick={() => retry.mutate(undefined, { onSuccess: () => onOpenChange(false) })} data-testid="admin-retry"><RotateCcw />{retry.isPending ? tc('saving') : t('retry')}</Button>
              ) : null}
              {g.status === 'queued' || g.status === 'running' ? (
                <Button variant="secondary" disabled={cancel.isPending} onClick={() => cancel.mutate(undefined, { onSuccess: () => onOpenChange(false) })} data-testid="admin-cancel-gen"><Undo2 />{t('cancel')}</Button>
              ) : null}
              {g.status === 'succeeded' && !g.refunded ? (
                <Button variant="secondary" onClick={() => setRefundOpen(true)} data-testid="admin-refund-gen"><Undo2 />{t('refund')}</Button>
              ) : null}
              <Button variant="ghost" onClick={() => onOpenChange(false)}>{tc('close')}</Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
      <ReasonDialog
        open={refundOpen}
        onOpenChange={setRefundOpen}
        title={t('refundTitle')}
        description={g ? t('refundDescription', { cost: g.cost, name: g.author.displayName }) : undefined}
        confirmLabel={g ? t('refundConfirm', { cost: g.cost }) : ''}
        pending={refund.isPending}
        onConfirm={(reason) => refund.mutateAsync(reason).then(() => setRefundOpen(false)).catch(() => undefined)}
      />
    </Dialog>
  );
}

function Row({ k, v }: { k: React.ReactNode; v: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-3"><dt className="shrink-0 text-text-muted">{k}</dt><dd className="min-w-0 truncate text-end">{v}</dd></div>;
}

export function GenerationsPage() {
  const t = useTranslations('admin.generations');
  const tc = useTranslations('admin.common');
  const locale = useLocale();
  const [f, setF] = React.useState({ q: '', status: '', model: '', user: '', kind: '', from: '', to: '' });
  const [page, setPage] = React.useState(1);
  const set = React.useCallback((k: keyof typeof f) => (v: string) => { setF((s) => ({ ...s, [k]: v })); setPage(1); }, []);
  const query = useAdmin<Paged<AdminGeneration> & { models: string[] }>('generations', { ...f, page, pageSize: 15 }, {
    poll: (d) => (d?.items.some((g) => g.status === 'queued' || g.status === 'running') ? 2000 : false),
  });
  const [sel, setSel] = React.useState<AdminGeneration | null>(null);
  const filtered = Object.values(f).some(Boolean);
  return (
    <div>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <Toolbar>
        <SearchInput value={f.q} onChange={set('q')} placeholder={t('searchPrompt')} />
        <SearchInput value={f.user} onChange={set('user')} placeholder={t('searchUser')} className="sm:w-48" />
        <FilterSelect label={t('col.status')} value={f.status} onChange={set('status')} options={(['queued', 'running', 'succeeded', 'failed', 'canceled'] as const).map((s) => ({ value: s, label: tc(`statusShort.${s}`) }))} />
        <FilterSelect label={t('col.model')} value={f.model} onChange={set('model')} options={(query.data?.models ?? []).map((m) => ({ value: m, label: modelName(m) }))} />
        <FilterSelect label={t('kind')} value={f.kind} onChange={set('kind')} options={(['image', 'video', 'audio'] as const).map((k) => ({ value: k, label: t(`kinds.${k}`) }))} />
        <DateInput label={tc('from')} value={f.from} onChange={set('from')} />
        <DateInput label={tc('to')} value={f.to} onChange={set('to')} />
        {filtered ? <Button variant="ghost" size="sm" onClick={() => { setF({ q: '', status: '', model: '', user: '', kind: '', from: '', to: '' }); setPage(1); }}>{tc('clearFilters')}</Button> : null}
      </Toolbar>
      {query.isError ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : (
        <>
          <DataTable testId="admin-generations-table" columns={generationColumns(t, locale)} rows={query.data?.items} rowKey={(g) => g.id} loading={query.isLoading} onRowClick={setSel} minWidth={980} />
          {query.data ? <Pagination page={query.data.page} pageSize={query.data.pageSize} total={query.data.total} onPage={setPage} /> : null}
        </>
      )}
      <GenerationDialog gen={sel} onOpenChange={(v) => !v && setSel(null)} />
    </div>
  );
}
