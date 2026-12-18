'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Pencil, Star } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Field } from '@/components/ui/input';
import { Switch } from '@/components/ui/controls';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { GenArt } from '@/components/media/gen-art';
import { useAdmin, useAdminAction, type AdminPreset, type Paged } from '@/lib/api/admin';
import type { L10n } from '@/lib/types';
import { fmtNumber, l10n } from '@/lib/utils';
import { DataTable, ErrorState, FilterSelect, Mono, PageHeader, Pagination, SearchInput, Toolbar, type Column } from './kit';

type Data = Paged<AdminPreset> & { categories: { id: string; name: L10n }[] };

export function PresetsPage() {
  const t = useTranslations('admin.presets');
  const tc = useTranslations('admin.common');
  const locale = useLocale();
  const [q, setQ] = React.useState('');
  const [category, setCategory] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [page, setPage] = React.useState(1);
  React.useEffect(() => setPage(1), [q, category, status]);
  const query = useAdmin<Data>('presets', { q, category, status, page, pageSize: 15 });
  const [edit, setEdit] = React.useState<AdminPreset | null>(null);
  const patch = useAdminAction<{ id: string; body: Record<string, unknown> }>((v) => ({ path: `presets/${v.id}`, method: 'PATCH', body: v.body }));
  const cats = query.data?.categories ?? [];
  const catName = (id: string) => l10n(cats.find((c) => c.id === id)?.name, locale) || id;

  const cols: Column<AdminPreset>[] = [
    { key: 'name', header: t('col.preset'), cell: (p) => (
      <span className="flex min-w-0 items-center gap-2.5">
        <GenArt seed={p.seed} className="size-11 shrink-0" />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 t-label">{l10n(p.name, locale)}{p.isNew ? <Badge variant="new">{t('new')}</Badge> : null}{p.overridden ? <Badge variant="pro">{t('edited')}</Badge> : null}</span>
          <Mono>{p.id}</Mono>
        </span>
      </span>
    ) },
    { key: 'cat', header: t('col.category'), cell: (p) => catName(p.category) },
    { key: 'kind', header: t('col.kind'), cell: (p) => t(`kinds.${p.kind}`) },
    { key: 'pop', header: t('col.popularity'), cell: (p) => <span className="font-mono text-[13px]">{fmtNumber(p.popularity, locale)}</span> },
    { key: 'featured', header: t('col.featured'), cell: (p) => (
      <Button size="icon-sm" variant="ghost" aria-pressed={p.featured} aria-label={p.featured ? t('unfeature') : t('feature')} onClick={(e) => { e.stopPropagation(); patch.mutate({ id: p.id, body: { featured: !p.featured } }); }} data-testid={`preset-feature-${p.id}`}>
        <Star className={p.featured ? 'fill-current text-warning' : 'text-text-muted'} />
      </Button>
    ) },
    { key: 'enabled', header: t('col.enabled'), cell: (p) => <Switch checked={p.enabled} onClick={(e) => e.stopPropagation()} onCheckedChange={(v) => patch.mutate({ id: p.id, body: { enabled: v } })} aria-label={t('toggle', { name: l10n(p.name, locale) })} /> },
    { key: 'edit', header: <span className="sr-only">{tc('actions')}</span>, cell: (p) => <Button size="icon-sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setEdit(p); }} aria-label={t('editNames')}><Pencil /></Button> },
  ];

  return (
    <div>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} testId="admin-presets-search" />
        <FilterSelect label={t('col.category')} value={category} onChange={setCategory} options={cats.map((c) => ({ value: c.id, label: l10n(c.name, locale) }))} />
        <FilterSelect label={tc('status')} value={status} onChange={setStatus} options={(['enabled', 'disabled', 'featured'] as const).map((s) => ({ value: s, label: t(`filter.${s}`) }))} />
      </Toolbar>
      {query.isError ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : (
        <>
          <DataTable testId="admin-presets-table" columns={cols} rows={query.data?.items} rowKey={(p) => p.id} loading={query.isLoading} onRowClick={setEdit} minWidth={900} />
          {query.data ? <Pagination page={query.data.page} pageSize={query.data.pageSize} total={query.data.total} onPage={setPage} /> : null}
        </>
      )}
      <PresetDialog preset={edit} onClose={() => setEdit(null)} />
    </div>
  );
}

function PresetDialog({ preset, onClose }: { preset: AdminPreset | null; onClose: () => void }) {
  const t = useTranslations('admin.presets');
  const tc = useTranslations('admin.common');
  const [en, setEn] = React.useState('');
  const [ar, setAr] = React.useState('');
  React.useEffect(() => { if (preset) { setEn(preset.name.en); setAr(preset.name.ar); } }, [preset]);
  const save = useAdminAction<Record<string, unknown>>((b) => ({ path: `presets/${preset!.id}`, method: 'PATCH', body: b }));
  return (
    <Dialog open={!!preset} onOpenChange={(v) => !v && onClose()}>
      <DialogContent size="sm">
        {preset ? (
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); save.mutate({ nameEn: en.trim(), nameAr: ar.trim() }, { onSuccess: onClose }); }}>
            <DialogHeader><DialogTitle>{t('editNames')}</DialogTitle><Mono>{preset.id}</Mono></DialogHeader>
            <DialogBody className="grid gap-3">
              <GenArt seed={preset.seed} className="aspect-[3/1] w-full" />
              <Field label={t('nameEn')} hint={t('nameHint')}><Input value={en} onChange={(e) => setEn(e.target.value)} maxLength={80} dir="ltr" /></Field>
              <Field label={t('nameAr')} hint={t('nameHint')}><Input value={ar} onChange={(e) => setAr(e.target.value)} maxLength={80} dir="rtl" /></Field>
            </DialogBody>
            <DialogFooter>
              <Button variant="ghost" onClick={onClose}>{tc('cancel')}</Button>
              <Button type="submit" variant="secondary" disabled={save.isPending}>{save.isPending ? tc('saving') : tc('save')}</Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
