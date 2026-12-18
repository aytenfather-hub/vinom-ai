'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Pencil, RotateCcw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { Button } from '@/components/ui/button';
import { Input, Field } from '@/components/ui/input';
import { Switch } from '@/components/ui/controls';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAdmin, useAdminAction, type AdminModel } from '@/lib/api/admin';
import { cn } from '@/lib/utils';
import { DataTable, ErrorState, FilterSelect, Mono, PageHeader, SearchInput, Toolbar, usd, type Column } from './kit';

const marginOf = (perUnit: number, providerUsd: number, creditUsd: number) => {
  const rev = perUnit * creditUsd;
  return rev > 0 ? (rev - providerUsd) / rev : 0;
};
export function MarginBadge({ value }: { value: number }) {
  return <span className={cn('font-mono text-[13px] font-semibold', value >= 0.5 ? 'text-success' : value >= 0.2 ? 'text-warning' : 'text-danger')}>{(value * 100).toFixed(1)}%</span>;
}

export function ModelsPage() {
  const t = useTranslations('admin.models');
  const tc = useTranslations('admin.common');
  const locale = useLocale();
  const q = useAdmin<{ items: AdminModel[]; creditUsd: number }>('models');
  const [kind, setKind] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [edit, setEdit] = React.useState<AdminModel | null>(null);
  const toggle = useAdminAction<{ slug: string; enabled: boolean }>((v) => ({ path: `models/${v.slug}`, method: 'PATCH', body: { enabled: v.enabled } }), {
    success: (_r, v) => (v.enabled ? t('enabledToast') : t('disabledToast')),
  });
  const reset = useAdminAction<string>((slug) => ({ path: `models/${slug}`, method: 'DELETE' }), { success: t('resetToast') });
  const creditUsd = q.data?.creditUsd ?? 0;
  const rows = (q.data?.items ?? []).filter((m) => (!kind || m.kind === kind) && (!search || `${m.name} ${m.slug}`.toLowerCase().includes(search.toLowerCase())));

  const cols: Column<AdminModel>[] = [
    { key: 'order', header: '#', cell: (m) => <span className="font-mono text-[13px] text-text-muted">{m.order}</span> },
    { key: 'name', header: t('col.model'), cell: (m) => (
      <span className="block min-w-0">
        <span className="flex items-center gap-1.5 t-label">{m.name}{m.comingSoon ? <Badge variant="outline">{t('soon')}</Badge> : null}{m.overridden ? <Badge variant="pro">{t('edited')}</Badge> : null}</span>
        <Mono>{m.slug}</Mono>
      </span>
    ) },
    { key: 'kind', header: t('col.kind'), cell: (m) => t(`kinds.${m.kind}`) },
    { key: 'provider', header: t('col.provider'), cell: (m) => <Mono className="text-text">{m.provider}</Mono> },
    { key: 'usd', header: t('col.providerUsd'), cell: (m) => <span className="font-mono text-[13px]">{usd(m.providerUsdPerUnit, locale, 3)}<span className="text-text-muted">/{t(`units.${m.unit}`)}</span></span> },
    { key: 'price', header: t('col.price'), cell: (m) => <span className="inline-flex items-center font-mono text-[13px]"><Credits value={m.perUnit} className="text-ember-ink" /><span className="text-text-muted">/{t(`units.${m.unit}`)}</span></span> },
    { key: 'margin', header: t('col.margin'), cell: (m) => <MarginBadge value={m.margin} /> },
    { key: 'tags', header: t('col.tags'), cell: (m) => <span className="flex flex-wrap gap-1">{m.tags.map((x) => <Badge key={x} variant="outline">{x}</Badge>)}</span> },
    { key: 'enabled', header: t('col.enabled'), cell: (m) => <Switch checked={m.enabled} onCheckedChange={(v) => toggle.mutate({ slug: m.slug, enabled: v })} aria-label={t('toggle', { name: m.name })} onClick={(e) => e.stopPropagation()} data-testid={`model-toggle-${m.slug}`} /> },
    { key: 'actions', header: <span className="sr-only">{tc('actions')}</span>, cell: (m) => (
      <span className="flex justify-end gap-1">
        <Button size="icon-sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setEdit(m); }} aria-label={t('editModel', { name: m.name })} data-testid={`model-edit-${m.slug}`}><Pencil /></Button>
        {m.overridden ? <Button size="icon-sm" variant="ghost" onClick={(e) => { e.stopPropagation(); reset.mutate(m.slug); }} aria-label={t('reset', { name: m.name })}><RotateCcw /></Button> : null}
      </span>
    ) },
  ];

  return (
    <div>
      <PageHeader title={t('title')} description={t('subtitle', { usd: usd(creditUsd, locale, 4) })} />
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} />
        <FilterSelect label={t('col.kind')} value={kind} onChange={setKind} options={(['image', 'video', 'audio'] as const).map((k) => ({ value: k, label: t(`kinds.${k}`) }))} />
      </Toolbar>
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : <DataTable testId="admin-models-table" columns={cols} rows={q.data ? rows : undefined} rowKey={(m) => m.slug} loading={q.isLoading} onRowClick={setEdit} minWidth={1080} />}
      <p className="mt-3 t-caption text-text-muted">{t('footnote')}</p>
      <ModelDialog model={edit} creditUsd={creditUsd} onClose={() => setEdit(null)} />
    </div>
  );
}

function ModelDialog({ model, creditUsd, onClose }: { model: AdminModel | null; creditUsd: number; onClose: () => void }) {
  const t = useTranslations('admin.models');
  const tc = useTranslations('admin.common');
  const locale = useLocale();
  const [perUnit, setPerUnit] = React.useState('');
  const [usdV, setUsd] = React.useState('');
  const [tags, setTags] = React.useState('');
  const [order, setOrder] = React.useState('');
  React.useEffect(() => {
    if (!model) return;
    setPerUnit(String(model.perUnit)); setUsd(String(model.providerUsdPerUnit)); setTags(model.tags.join(', ')); setOrder(String(model.order));
  }, [model]);
  const save = useAdminAction<Record<string, unknown>>((b) => ({ path: `models/${model!.slug}`, method: 'PATCH', body: b }), { success: t('savedToast') });
  const p = Math.floor(Number(perUnit)), u = Number(usdV), o = Math.floor(Number(order));
  const valid = p >= 1 && p <= 1000 && Number.isFinite(u) && u >= 0 && u <= 100 && o >= 0 && o <= 999;
  const margin = valid ? marginOf(p, u, creditUsd) : 0;
  return (
    <Dialog open={!!model} onOpenChange={(v) => !v && onClose()}>
      <DialogContent size="sm" data-testid="model-dialog">
        {model ? (
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            save.mutate({ perUnit: p, providerUsdPerUnit: u, order: o, tags: tags.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 8) }, { onSuccess: onClose });
          }}>
            <DialogHeader>
              <DialogTitle>{t('editModel', { name: model.name })}</DialogTitle>
              <DialogDescription>{t('dialogHint')}</DialogDescription>
            </DialogHeader>
            <DialogBody className="grid gap-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label={t('col.price')} hint={`✦ / ${t(`units.${model.unit}`)} · ${t('default', { n: model.defaultPerUnit })}`}>
                  <Input type="number" min={1} max={1000} step={1} value={perUnit} onChange={(e) => setPerUnit(e.target.value)} className="font-mono" data-testid="model-price" />
                </Field>
                <Field label={t('col.providerUsd')} hint={`USD / ${t(`units.${model.unit}`)}`}>
                  <Input type="number" min={0} max={100} step={0.001} value={usdV} onChange={(e) => setUsd(e.target.value)} className="font-mono" />
                </Field>
              </div>
              <div className="flex items-center justify-between rounded-md bg-surface-2 px-3 py-2.5 t-label">
                <span className="text-text-muted">{t('marginPreview', { revenue: usd(valid ? p * creditUsd : 0, locale, 3) })}</span>
                <MarginBadge value={margin} />
              </div>
              <Field label={t('col.tags')} hint={t('tagsHint')}><Input value={tags} onChange={(e) => setTags(e.target.value)} maxLength={160} /></Field>
              <Field label={t('col.order')}><Input type="number" min={0} max={999} value={order} onChange={(e) => setOrder(e.target.value)} className="font-mono" /></Field>
            </DialogBody>
            <DialogFooter>
              <Button variant="ghost" onClick={onClose}>{tc('cancel')}</Button>
              <Button type="submit" variant="secondary" disabled={!valid || save.isPending} data-testid="model-save">{save.isPending ? tc('saving') : tc('save')}</Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
