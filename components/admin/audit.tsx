'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAdmin, type AdminAudit, type Paged } from '@/lib/api/admin';
import { fmtDate } from '@/lib/utils';
import { DataTable, DateInput, ErrorState, FilterSelect, Mono, PageHeader, Pagination, SearchInput, Toolbar, When, type Column } from './kit';
import { UserCell } from './users';

type Data = Paged<AdminAudit> & { actors: { id: string; name: string }[]; actions: string[] };

export function AuditPage() {
  const t = useTranslations('admin.audit');
  const tc = useTranslations('admin.common');
  const locale = useLocale();
  const [f, setF] = React.useState({ actor: '', action: '', q: '', from: '', to: '' });
  const [page, setPage] = React.useState(1);
  const set = React.useCallback((k: keyof typeof f) => (v: string) => { setF((s) => ({ ...s, [k]: v })); setPage(1); }, []);
  const query = useAdmin<Data>('audit', { ...f, page, pageSize: 20 });
  const [sel, setSel] = React.useState<AdminAudit | null>(null);
  const groups = [...new Set((query.data?.actions ?? []).map((a) => a.split('.')[0]))];

  const cols: Column<AdminAudit>[] = [
    { key: 'when', header: t('col.when'), cell: (a) => <When iso={a.createdAt} relative /> },
    { key: 'actor', header: t('col.actor'), cell: (a) => <UserCell name={a.actor.displayName} seed={a.actor.avatarSeed} /> },
    { key: 'action', header: t('col.action'), cell: (a) => <Mono className="rounded-sm bg-surface-2 px-1.5 py-0.5 text-text">{a.action}</Mono> },
    { key: 'target', header: t('col.target'), cell: (a) => <Mono>{a.target}</Mono> },
    { key: 'details', header: t('col.details'), cell: (a) => <span className="line-clamp-1 max-w-[360px] t-caption text-text-muted" translate="no" dir="auto">{a.details ?? '—'}</span> },
  ];
  return (
    <div>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <Toolbar>
        <SearchInput value={f.q} onChange={set('q')} placeholder={t('search')} />
        <FilterSelect label={t('col.actor')} value={f.actor} onChange={set('actor')} options={(query.data?.actors ?? []).map((a) => ({ value: a.id, label: a.name }))} />
        <FilterSelect label={t('col.action')} value={f.action} onChange={set('action')} options={[...groups.map((g) => ({ value: g, label: `${g}.*` })), ...(query.data?.actions ?? []).map((a) => ({ value: a, label: a }))]} />
        <DateInput label={tc('from')} value={f.from} onChange={set('from')} />
        <DateInput label={tc('to')} value={f.to} onChange={set('to')} />
        {Object.values(f).some(Boolean) ? <Button variant="ghost" size="sm" onClick={() => { setF({ actor: '', action: '', q: '', from: '', to: '' }); setPage(1); }}>{tc('clearFilters')}</Button> : null}
      </Toolbar>
      {query.isError ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : (
        <>
          <DataTable testId="admin-audit-table" columns={cols} rows={query.data?.items} rowKey={(a) => a.id} loading={query.isLoading} onRowClick={setSel} empty={t('empty')} minWidth={860} />
          {query.data ? <Pagination page={query.data.page} pageSize={query.data.pageSize} total={query.data.total} onPage={setPage} /> : null}
        </>
      )}
      <Dialog open={!!sel} onOpenChange={(v) => !v && setSel(null)}>
        <DialogContent size="sm" data-testid="audit-detail">
          {sel ? (
            <>
              <DialogHeader><DialogTitle>{t('detail')}</DialogTitle><Mono>{sel.id}</Mono></DialogHeader>
              <DialogBody>
                <dl className="grid gap-2.5 t-caption">
                  <Row k={t('col.when')} v={fmtDate(sel.createdAt, locale, { dateStyle: 'full', timeStyle: 'medium' })} />
                  <Row k={t('col.actor')} v={<>{sel.actor.displayName} <Mono>({sel.adminId})</Mono></>} />
                  <Row k={t('col.action')} v={<Mono className="text-text">{sel.action}</Mono>} />
                  <Row k={t('col.target')} v={<Mono className="text-text">{sel.target}</Mono>} />
                  <div><dt className="mb-1 text-text-muted">{t('col.details')}</dt><dd className="whitespace-pre-wrap rounded-sm bg-surface-2 p-2 t-body" translate="no" dir="auto">{sel.details || '—'}</dd></div>
                  <div><dt className="mb-1 text-text-muted">{t('raw')}</dt><dd><pre className="overflow-auto rounded-sm bg-surface-2 p-2 font-mono text-[11px] text-text-muted" dir="ltr">{JSON.stringify({ id: sel.id, adminId: sel.adminId, action: sel.action, target: sel.target, details: sel.details, createdAt: sel.createdAt }, null, 2)}</pre></dd></div>
                </dl>
              </DialogBody>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Row({ k, v }: { k: React.ReactNode; v: React.ReactNode }) {
  return <div className="flex items-start justify-between gap-3"><dt className="shrink-0 text-text-muted">{k}</dt><dd className="min-w-0 text-end">{v}</dd></div>;
}
