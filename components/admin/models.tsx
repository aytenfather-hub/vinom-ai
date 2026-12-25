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
import { useAdmin, useAdminAction, type AdminModel, type AdminModelsData, type ElevenQuotaView, type ProviderHealth } from '@/lib/api/admin';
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
  const q = useAdmin<AdminModelsData>('models', {}, { poll: () => 30_000 });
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
      {q.data?.spend && q.data.providers ? <HealthPanel spend={q.data.spend} providers={q.data.providers} quota={q.data.quota?.elevenlabs} /> : null}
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
  const [res, setRes] = React.useState<Record<string, { perUnit: string; usd: string }>>({});
  React.useEffect(() => {
    if (!model) return;
    setPerUnit(String(model.perUnit)); setUsd(String(model.providerUsdPerUnit)); setTags(model.tags.join(', ')); setOrder(String(model.order));
    setRes(Object.fromEntries(Object.entries(model.res ?? {}).map(([k, v]) => [k, { perUnit: String(v.perUnit), usd: String(v.providerUsdPerUnit) }])));
  }, [model]);
  const resOut = Object.fromEntries(Object.entries(res).map(([k, v]) => [k, { perUnit: Math.floor(Number(v.perUnit)), providerUsdPerUnit: Number(v.usd) }]));
  const resValid = Object.values(resOut).every((v) => v.perUnit >= 1 && v.perUnit <= 1000 && Number.isFinite(v.providerUsdPerUnit) && v.providerUsdPerUnit >= 0 && v.providerUsdPerUnit <= 100);
  const save = useAdminAction<Record<string, unknown>>((b) => ({ path: `models/${model!.slug}`, method: 'PATCH', body: b }), { success: t('savedToast') });
  const p = Math.floor(Number(perUnit)), u = Number(usdV), o = Math.floor(Number(order));
  const valid = p >= 1 && p <= 1000 && Number.isFinite(u) && u >= 0 && u <= 100 && o >= 0 && o <= 999 && resValid;
  const margin = valid ? marginOf(p, u, creditUsd) : 0;
  return (
    <Dialog open={!!model} onOpenChange={(v) => !v && onClose()}>
      <DialogContent size="sm" data-testid="model-dialog">
        {model ? (
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            save.mutate({ perUnit: p, providerUsdPerUnit: u, order: o, tags: tags.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 8), ...(Object.keys(resOut).length ? { res: resOut } : {}) }, { onSuccess: onClose });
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
              {Object.keys(res).length ? (
                <div className="grid gap-2" data-testid="model-res">
                  <span className="t-label text-text-muted">{t('resPrices')}</span>
                  {Object.entries(res).map(([k, v]) => (
                    <div key={k} className="grid grid-cols-[56px_1fr_1fr_auto] items-center gap-2">
                      <Mono>{k}</Mono>
                      <Input type="number" min={1} max={1000} step={1} value={v.perUnit} aria-label={`${k} ✦`} onChange={(e) => setRes((r) => ({ ...r, [k]: { ...r[k], perUnit: e.target.value } }))} className="font-mono" />
                      <Input type="number" min={0} max={100} step={0.001} value={v.usd} aria-label={`${k} USD`} onChange={(e) => setRes((r) => ({ ...r, [k]: { ...r[k], usd: e.target.value } }))} className="font-mono" />
                      <MarginBadge value={marginOf(Math.floor(Number(v.perUnit)), Number(v.usd), creditUsd)} />
                    </div>
                  ))}
                </div>
              ) : null}
              {model.routes?.length ? (
                <div className="grid gap-1">
                  <span className="t-label text-text-muted">{t('routes')}</span>
                  {model.routes.map((r) => <Mono key={`${r.provider}-${r.priority}`} className={cn(!r.enabled && 'line-through')}>{r.priority}. {r.provider} · {r.model}</Mono>)}
                </div>
              ) : null}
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

/** ElevenLabs monthly credits, next to the daily spend bar: used / limit, % and renewal date. */
function ElevenQuotaMeter({ quota }: { quota: ElevenQuotaView | null }) {
  const t = useTranslations('admin.models.health.eleven');
  const locale = useLocale();
  const num = (n: number) => n.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US');
  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'long' });
  const known = !!quota && quota.used !== null && quota.limit !== null && quota.pct !== null;
  const pct = known ? Math.min(100, quota.pct as number) : 0;
  const tone = quota?.paused || pct >= 100 ? 'bg-danger' : pct >= (quota?.alertPct ?? 80) ? 'bg-warning' : 'bg-success';
  return (
    <div data-testid="admin-eleven-quota">
      <div className="flex flex-wrap items-baseline justify-between gap-2 t-caption">
        <span className="font-mono text-text" dir="ltr">
          {known ? t('used', { used: num(quota.used as number), limit: num(quota.limit as number) }) : t('title')}
        </span>
        <span className="flex items-center gap-2">
          {quota?.paused ? <Badge variant="outline" className="text-danger">{t('paused')}</Badge> : null}
          {known ? <span className="font-mono text-text-muted">{pct.toFixed(0)}%</span> : null}
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={t('title')} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div className={cn('h-full rounded-full', tone)} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 t-caption text-text-muted">
        {!quota
          ? t('none')
          : quota.error === 'missing_permission'
            ? t('permission')
            : quota.error && !known
              ? t('error')
              : [
                  t('left', { n: num(quota.remaining ?? 0) }),
                  quota.resetAt ? t('renews', { date: day(quota.resetAt) }) : null,
                  t('hint', { pct: quota.alertPct }),
                ].filter(Boolean).join(' · ')}
      </p>
    </div>
  );
}

/** The daily provider spend cap (all providers, USD): reason required, audited, admin + 2FA on the server. */
function SpendCapEditor({ capUsd }: { capUsd: number }) {
  const t = useTranslations('admin.models.health');
  const [open, setOpen] = React.useState(false);
  const [cap, setCap] = React.useState(String(capUsd));
  const [reason, setReason] = React.useState('');
  const save = useAdminAction<{ capUsd: number; reason: string }>((v) => ({ path: 'spend-cap', body: v }), { success: t('capSaved') });
  const n = Number(cap);
  const valid = Number.isFinite(n) && n >= 0.5 && n <= 200 && reason.trim().length >= 5;
  return (
    <>
      <Button size="sm" variant="ghost" className="mt-1" onClick={() => { setCap(String(capUsd)); setReason(''); setOpen(true); }} data-testid="spend-cap-edit"><Pencil />{t('editCap')}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t('editCap')}</DialogTitle><DialogDescription>{t('capHint')}</DialogDescription></DialogHeader>
          <DialogBody className="flex flex-col gap-3">
            <Field label={t('capLabel')}><Input type="number" min={0.5} max={200} step={0.5} value={cap} onChange={(e) => setCap(e.target.value)} dir="ltr" data-testid="spend-cap-input" /></Field>
            <Field label={t('reason')}><Input value={reason} onChange={(e) => setReason(e.target.value)} data-testid="spend-cap-reason" /></Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>{t('cancel')}</Button>
            <Button disabled={!valid || save.isPending} onClick={() => save.mutate({ capUsd: n, reason: reason.trim() }, { onSuccess: () => setOpen(false) })} data-testid="spend-cap-save">{t('save')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function HealthPanel({ spend, providers, quota }: { spend: NonNullable<AdminModelsData['spend']>; providers: ProviderHealth[]; quota?: ElevenQuotaView | null }) {
  const t = useTranslations('admin.models.health');
  const tm = useTranslations('admin.models');
  const locale = useLocale();
  const clear = useAdminAction<string>((id) => ({ path: `providers/${id}`, body: { action: 'clear_cooldown' } }), { success: tm('clearedToast') });
  const pct = spend.capUsd > 0 ? Math.min(100, (spend.usd / spend.capUsd) * 100) : 0;
  const tone = pct >= 100 ? 'bg-danger' : pct >= spend.alertPct ? 'bg-warning' : 'bg-success';
  const time = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  return (
    <section className="mb-4 rounded-lg border border-border bg-surface p-4" data-testid="admin-provider-health">
      <h2 className="t-label text-text">{t('title')}</h2>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 t-caption">
            <span className="font-mono text-text" dir="ltr">{t('spend', { spent: usd(spend.usd, locale, 3), cap: usd(spend.capUsd, locale, 2) })}</span>
            <span className="font-mono text-text-muted">{pct.toFixed(0)}%</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={t('title')} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
            <div className={cn('h-full rounded-full', tone)} style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1.5 t-caption text-text-muted">{t('spendHint', { pct: spend.alertPct })}</p>
          <SpendCapEditor capUsd={spend.capUsd} />
        </div>
        <ElevenQuotaMeter quota={quota ?? null} />
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {providers.map((p) => (
          <li key={p.id} className="rounded-md bg-surface-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="t-label text-text">{p.name}</span>
              {!p.enabled ? <Badge variant="outline">{t('off')}</Badge> : p.coolingDown && p.unavailableUntil ? <Badge variant="outline" className="text-warning">{t('cooling', { time: time(p.unavailableUntil) })}</Badge> : <Badge variant="outline" className="text-success">{t('ready')}</Badge>}
            </div>
            <p className="mt-1 font-mono text-[12px] text-text-muted" dir="ltr">{t('calls', { n: p.calls, usd: usd(p.spentUsd, locale, 3) })}</p>
            {p.paused ? <p className="mt-1 t-caption text-warning" data-testid={`provider-paused-${p.id}`}>{t('pausedSwitch', { flag: `providers.${p.id}_paused` })}</p> : null}
            {p.balance && p.balance.state !== 'ok' ? (
              <p className={cn('mt-1 t-caption', p.balance.state === 'empty' ? 'text-danger' : 'text-warning')} data-testid={`provider-balance-${p.id}`}>
                {t(`balance.${p.balance.state}`)}{p.balance.amount != null ? <span className="font-mono" dir="ltr"> · {usd(p.balance.amount, locale, 2)}</span> : null}
              </p>
            ) : p.balance?.amount != null ? (
              <p className="mt-1 t-caption text-text-muted" data-testid={`provider-balance-${p.id}`}>{t('balance.ok')} <span className="font-mono" dir="ltr">{usd(p.balance.amount, locale, 2)}</span></p>
            ) : null}
            {p.balanceError ? <p className="mt-1 t-caption text-text-muted" lang="en" dir="ltr">{t('balanceUnread')}: {p.balanceError}</p> : null}
            {p.lastError ? <p className="mt-1 line-clamp-2 t-caption text-text-muted" lang="en" dir="ltr" title={p.lastError}>{t('lastError')}: {p.lastError}</p> : null}
            {p.coolingDown || p.balance?.state === 'empty' ? <Button size="sm" variant="ghost" className="mt-1" disabled={clear.isPending} onClick={() => clear.mutate(p.id)} data-testid={`provider-resume-${p.id}`}>{t('clear')}</Button> : null}
            {p.balance?.state === 'empty' ? <p className="mt-1 t-caption text-text-muted">{t('autoMaint')}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
