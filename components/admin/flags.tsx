'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Field } from '@/components/ui/input';
import { Slider, Switch } from '@/components/ui/controls';
import { Skeleton } from '@/components/ui/card';
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAdmin, useAdminAction, type FeatureFlag } from '@/lib/api/admin';
import { ErrorState, Mono, PageHeader, When } from './kit';

export function FlagsPage() {
  const t = useTranslations('admin.flags');
  const tc = useTranslations('admin.common');
  const q = useAdmin<{ items: FeatureFlag[] }>('flags');
  const [creating, setCreating] = React.useState(false);
  const [del, setDel] = React.useState<FeatureFlag | null>(null);
  const remove = useAdminAction<string>((key) => ({ path: `flags/${key}`, method: 'DELETE' }), { success: t('deleted') });
  return (
    <div>
      <PageHeader title={t('title')} description={t('subtitle')} actions={<Button variant="secondary" onClick={() => setCreating(true)} data-testid="flag-new"><Plus />{t('new')}</Button>} />
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.data ? <div className="grid gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-lg" />)}</div> : (
        <ul className="grid gap-3 lg:grid-cols-2" data-testid="flag-list">
          {q.data.items.map((f) => <FlagCard key={f.key} flag={f} onDelete={() => setDel(f)} />)}
          {!q.data.items.length ? <li className="t-body text-text-muted">{t('empty')}</li> : null}
        </ul>
      )}
      <CreateFlag open={creating} onOpenChange={setCreating} />
      <ConfirmDialog open={!!del} onOpenChange={(v) => !v && setDel(null)} title={t('deleteTitle', { key: del?.key ?? '' })} description={t('deleteBody')} confirmLabel={tc('delete')} cancelLabel={tc('cancel')} danger typeToConfirm={del?.key} pending={remove.isPending} onConfirm={() => del && remove.mutate(del.key, { onSuccess: () => setDel(null) })} />
    </div>
  );
}

function FlagCard({ flag, onDelete }: { flag: FeatureFlag; onDelete: () => void }) {
  const t = useTranslations('admin.flags');
  const tc = useTranslations('admin.common');
  const [pct, setPct] = React.useState(flag.rolloutPercent);
  const [desc, setDesc] = React.useState(flag.description);
  React.useEffect(() => setPct(flag.rolloutPercent), [flag.rolloutPercent]);
  React.useEffect(() => setDesc(flag.description), [flag.description]);
  const patch = useAdminAction<Record<string, unknown>>((b) => ({ path: `flags/${flag.key}`, method: 'PATCH', body: b }), { success: t('saved') });
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-line bg-surface-1 p-4" data-testid={`flag-${flag.key}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Mono className="text-[13px] font-semibold text-text">{flag.key}</Mono>
          <p className="mt-0.5 t-caption text-text-muted">{t('updated')} <When iso={flag.updatedAt} relative /></p>
        </div>
        <div className="flex items-center gap-1">
          <Switch checked={flag.enabled} onCheckedChange={(v) => patch.mutate({ enabled: v })} aria-label={t('toggle', { key: flag.key })} data-testid={`flag-toggle-${flag.key}`} />
          <Button size="icon-sm" variant="ghost" onClick={onDelete} aria-label={tc('delete')}><Trash2 /></Button>
        </div>
      </div>
      <Input value={desc} onChange={(e) => setDesc(e.target.value)} onBlur={() => desc.trim() !== flag.description && patch.mutate({ description: desc.trim() })} aria-label={t('description')} className="h-10" maxLength={200} placeholder={t('descriptionPlaceholder')} />
      <div className={flag.enabled ? '' : 'opacity-50'}>
        <div className="mb-1.5 flex items-center justify-between t-caption text-text-muted">
          <span>{t('rollout')}</span>
          <span className="font-mono text-[13px] text-text">{pct}%</span>
        </div>
        <Slider value={[pct]} min={0} max={100} step={5} onValueChange={([v]) => setPct(v)} onValueCommit={([v]) => v !== flag.rolloutPercent && patch.mutate({ rolloutPercent: v })} aria-label={t('rolloutFor', { key: flag.key })} disabled={!flag.enabled} />
        <p className="mt-1.5 t-caption text-text-muted">{!flag.enabled ? t('offHint') : pct === 100 ? t('allUsers') : pct === 0 ? t('noUsers') : t('someUsers', { pct })}</p>
      </div>
    </li>
  );
}

function CreateFlag({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = useTranslations('admin.flags');
  const tc = useTranslations('admin.common');
  const [key, setKey] = React.useState('');
  const [desc, setDesc] = React.useState('');
  React.useEffect(() => { if (!open) { setKey(''); setDesc(''); } }, [open]);
  const create = useAdminAction<Record<string, unknown>>((b) => ({ path: 'flags', body: b }), { success: t('created') });
  const ok = /^[a-z0-9_]{2,40}$/.test(key);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); if (ok) create.mutate({ key, description: desc.trim(), enabled: false, rolloutPercent: 0 }, { onSuccess: () => onOpenChange(false) }); }}>
          <DialogHeader><DialogTitle>{t('new')}</DialogTitle></DialogHeader>
          <DialogBody className="grid gap-3">
            <Field label={t('key')} hint={t('keyHint')} error={key && !ok ? t('keyError') : undefined}><Input value={key} onChange={(e) => setKey(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))} className="font-mono" dir="ltr" maxLength={40} data-testid="flag-key" /></Field>
            <Field label={t('description')}><Input value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={200} /></Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>{tc('cancel')}</Button>
            <Button type="submit" variant="secondary" disabled={!ok || create.isPending} data-testid="flag-create">{create.isPending ? tc('saving') : tc('create')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
