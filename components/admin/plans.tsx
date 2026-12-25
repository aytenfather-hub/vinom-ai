'use client';
import { DemoOnly } from '@/components/providers/demo-only';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { Button } from '@/components/ui/button';
import { Input, Field } from '@/components/ui/input';
import { Checkbox, Switch } from '@/components/ui/controls';
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAdmin, useAdminAction, type Coupon, type Plan } from '@/lib/api/admin';
import type { PlanId } from '@/lib/types';
import { fmtNumber, l10n } from '@/lib/utils';
import { DataTable, ErrorState, Mono, PageHeader, Section, When, usd, type Column } from './kit';

type Data = { plans: (Plan & { subscribers: number })[]; coupons: Coupon[] };
const PLAN_IDS: PlanId[] = ['free', 'basic', 'pro', 'ultimate', 'business'];

export function PlansPage() {
  const t = useTranslations('admin.plans');
  const tc = useTranslations('admin.common');
  const locale = useLocale();
  const q = useAdmin<Data>('plans');
  const [edit, setEdit] = React.useState<Coupon | 'new' | null>(null);
  const [del, setDel] = React.useState<Coupon | null>(null);
  const patch = useAdminAction<{ id: string; body: Record<string, unknown> }>((v) => ({ path: `coupons/${v.id}`, method: 'PATCH', body: v.body }));
  const remove = useAdminAction<string>((id) => ({ path: `coupons/${id}`, method: 'DELETE' }), { success: t('deleted') });
  const banner = q.data?.coupons.find((c) => c.banner && c.active);

  const planCols: Column<Data['plans'][number]>[] = [
    { key: 'name', header: t('col.plan'), cell: (p) => <span className="flex items-center gap-1.5 t-label">{l10n(p.name, locale)}{p.popular ? <Badge variant="pro">{t('popular')}</Badge> : null}</span> },
    { key: 'monthly', header: t('col.monthly'), cell: (p) => <span className="font-mono text-[13px]">{usd(p.priceMonthly, locale, 0)}</span> },
    { key: 'yearly', header: t('col.yearly'), cell: (p) => <span className="font-mono text-[13px]">{usd(p.priceYearly, locale, 0)}</span> },
    { key: 'credits', header: t('col.credits'), cell: (p) => <span className="font-mono text-[13px]">{p.monthlyCredits ? <Credits value={fmtNumber(p.monthlyCredits, locale)} /> : t('daily', { n: p.trialCredits ?? p.dailyFreeCredits ?? 0 })}</span> },
    { key: 'conc', header: t('col.concurrency'), cell: (p) => <span className="font-mono text-[13px]">{p.concurrency}</span> },
    { key: 'res', header: t('col.maxRes'), cell: (p) => <span className="font-mono text-[13px]">{p.maxResolution}</span> },
    { key: 'subs', header: t('col.subscribers'), cell: (p) => <span className="font-mono text-[13px]">{fmtNumber(p.subscribers, locale)}</span> },
  ];
  const couponCols: Column<Coupon>[] = [
    { key: 'code', header: t('coupon.code'), cell: (c) => <span className="flex items-center gap-1.5"><Mono className="text-[13px] font-semibold text-text">{c.code}</Mono>{c.banner && c.active ? <Badge variant="promo">{t('coupon.inHeader')}</Badge> : null}</span> },
    { key: 'off', header: t('coupon.percentOff'), cell: (c) => <span className="font-mono text-[13px]">{c.percentOff}%</span> },
    { key: 'applies', header: t('coupon.appliesTo'), cell: (c) => <span className="t-caption">{c.appliesTo === 'all' ? t('coupon.allPlans') : c.appliesTo.map((id) => l10n(q.data?.plans.find((p) => p.id === id)?.name, locale) || id).join(', ')}</span> },
    { key: 'exp', header: t('coupon.expires'), cell: (c) => c.expiresAt ? (Date.parse(c.expiresAt) < Date.now() ? <Badge variant="danger">{t('coupon.expired')}</Badge> : <When iso={c.expiresAt} />) : <span className="text-text-muted">{t('coupon.noExpiry')}</span> },
    { key: 'uses', header: t('coupon.uses'), cell: (c) => <span className="font-mono text-[13px]">{fmtNumber(c.redemptions, locale)}{c.maxRedemptions ? ` / ${fmtNumber(c.maxRedemptions, locale)}` : ''}</span> },
    { key: 'active', header: t('coupon.active'), cell: (c) => <Switch checked={c.active} onCheckedChange={(v) => patch.mutate({ id: c.id, body: { active: v } })} aria-label={t('coupon.toggle', { code: c.code })} /> },
    { key: 'banner', header: t('coupon.banner'), cell: (c) => <Switch checked={!!c.banner && c.active} disabled={!c.active} onCheckedChange={(v) => patch.mutate({ id: c.id, body: { banner: v } })} aria-label={t('coupon.bannerToggle', { code: c.code })} data-testid={`coupon-banner-${c.code}`} /> },
    { key: 'actions', header: <span className="sr-only">{tc('actions')}</span>, cell: (c) => (
      <span className="flex justify-end gap-1">
        <Button size="icon-sm" variant="ghost" onClick={() => setEdit(c)} aria-label={t('coupon.edit', { code: c.code })}><Pencil /></Button>
        <Button size="icon-sm" variant="ghost" onClick={() => setDel(c)} aria-label={t('coupon.delete', { code: c.code })}><Trash2 /></Button>
      </span>
    ) },
  ];

  return (
    <div>
      <PageHeader title={t('title')} description={t('subtitle')} />
      {q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      <Section title={t('plansTitle')} className="mb-4">
        <DemoOnly><p className="mb-3 t-caption text-text-muted">{t('plansHint')}</p></DemoOnly>
        <DataTable columns={planCols} rows={q.data?.plans} rowKey={(p) => p.id} loading={q.isLoading} minWidth={720} />
      </Section>
      <Section
        title={t('couponsTitle')}
        actions={<Button variant="secondary" size="sm" onClick={() => setEdit('new')} data-testid="coupon-new"><Plus />{t('coupon.new')}</Button>}
      >
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-md bg-surface-2 px-3 py-2.5 t-caption text-text-muted">
          <Megaphone className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">{banner ? t('bannerActive', { code: banner.code }) : t('bannerNone')}</span>
          {banner ? (
            <span className="inline-flex items-center gap-2" aria-label={t('preview')}>
              <span className="relative inline-flex h-8 items-center rounded-pill bg-text px-3 t-label text-ink">
                {t('upgrade')}
                <Badge variant="promo" className="absolute -end-2 -top-2 rounded-full px-1.5 text-[9px]">{t('percentOff', { n: banner.percentOff })}</Badge>
              </span>
            </span>
          ) : null}
        </div>
        <DataTable testId="admin-coupons-table" columns={couponCols} rows={q.data?.coupons} rowKey={(c) => c.id} loading={q.isLoading} minWidth={920} />
      </Section>
      <CouponDialog coupon={edit} plans={q.data?.plans ?? []} onClose={() => setEdit(null)} />
      <ConfirmDialog
        open={!!del}
        onOpenChange={(v) => !v && setDel(null)}
        title={t('coupon.deleteTitle', { code: del?.code ?? '' })}
        description={t('coupon.deleteBody')}
        confirmLabel={tc('delete')}
        cancelLabel={tc('cancel')}
        danger
        pending={remove.isPending}
        onConfirm={() => del && remove.mutate(del.id, { onSuccess: () => setDel(null) })}
      />
    </div>
  );
}

function CouponDialog({ coupon, plans, onClose }: { coupon: Coupon | 'new' | null; plans: Plan[]; onClose: () => void }) {
  const t = useTranslations('admin.plans.coupon');
  const tc = useTranslations('admin.common');
  const locale = useLocale();
  const isNew = coupon === 'new';
  const [code, setCode] = React.useState('');
  const [off, setOff] = React.useState('20');
  const [expires, setExpires] = React.useState('');
  const [max, setMax] = React.useState('');
  const [all, setAll] = React.useState(true);
  const [applies, setApplies] = React.useState<PlanId[]>([]);
  const [active, setActive] = React.useState(true);
  const [banner, setBanner] = React.useState(false);
  React.useEffect(() => {
    if (!coupon) return;
    const c = coupon === 'new' ? null : coupon;
    setCode(c?.code ?? ''); setOff(String(c?.percentOff ?? 20)); setExpires(c?.expiresAt?.slice(0, 10) ?? ''); setMax(c?.maxRedemptions ? String(c.maxRedemptions) : '');
    setAll(!c || c.appliesTo === 'all'); setApplies(c && c.appliesTo !== 'all' ? c.appliesTo : []); setActive(c?.active ?? true); setBanner(!!c?.banner);
  }, [coupon]);
  const save = useAdminAction<Record<string, unknown>>((b) => (isNew ? { path: 'coupons', body: b } : { path: `coupons/${(coupon as Coupon).id}`, method: 'PATCH', body: b }), { success: isNew ? t('created') : tc('saved') });
  const pct = Math.floor(Number(off));
  const codeOk = /^[A-Za-z0-9_-]{3,24}$/.test(code.trim());
  const valid = codeOk && pct >= 1 && pct <= 100 && (all || applies.length > 0) && (!max || Number(max) >= 1);
  return (
    <Dialog open={!!coupon} onOpenChange={(v) => !v && onClose()}>
      <DialogContent size="sm" data-testid="coupon-dialog">
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          save.mutate({
            code: code.trim().toUpperCase(), percentOff: pct, appliesTo: all ? 'all' : applies,
            expiresAt: expires ? new Date(`${expires}T23:59:59Z`).toISOString() : null, maxRedemptions: max ? Math.floor(Number(max)) : null, active, banner: banner && active,
          }, { onSuccess: onClose });
        }}>
          <DialogHeader><DialogTitle>{isNew ? t('new') : t('edit', { code: (coupon as Coupon | null)?.code ?? '' })}</DialogTitle></DialogHeader>
          <DialogBody className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('code')} error={code && !codeOk ? t('codeError') : undefined}><Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="font-mono uppercase" dir="ltr" maxLength={24} data-testid="coupon-code" /></Field>
              <Field label={t('percentOff')}><Input type="number" min={1} max={100} value={off} onChange={(e) => setOff(e.target.value)} className="font-mono" data-testid="coupon-off" /></Field>
              <Field label={t('expires')}><Input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} className="font-mono" /></Field>
              <Field label={t('maxUses')} hint={t('maxUsesHint')}><Input type="number" min={1} value={max} onChange={(e) => setMax(e.target.value)} className="font-mono" /></Field>
            </div>
            <fieldset className="grid gap-2">
              <legend className="mb-1.5 t-label text-text-muted">{t('appliesTo')}</legend>
              <label className="flex items-center gap-2 t-label"><Checkbox checked={all} onCheckedChange={(v) => setAll(v === true)} />{t('allPlans')}</label>
              {!all ? (
                <div className="flex flex-wrap gap-3 ps-1">
                  {PLAN_IDS.filter((id) => id !== 'free').map((id) => (
                    <label key={id} className="flex items-center gap-2 t-label">
                      <Checkbox checked={applies.includes(id)} onCheckedChange={(v) => setApplies((a) => (v === true ? [...a, id] : a.filter((x) => x !== id)))} />
                      {l10n(plans.find((p) => p.id === id)?.name, locale) || id}
                    </label>
                  ))}
                </div>
              ) : null}
            </fieldset>
            <label className="flex items-center justify-between gap-3 rounded-md bg-surface-2 px-3 py-2.5 t-label">{t('active')}<Switch checked={active} onCheckedChange={setActive} /></label>
            <label className="flex items-center justify-between gap-3 rounded-md bg-surface-2 px-3 py-2.5 t-label">
              <span>{t('banner')}<span className="block t-caption font-normal text-text-muted">{t('bannerHint')}</span></span>
              <Switch checked={banner && active} disabled={!active} onCheckedChange={setBanner} data-testid="coupon-banner" />
            </label>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>{tc('cancel')}</Button>
            <Button type="submit" variant="secondary" disabled={!valid || save.isPending} data-testid="coupon-save">{save.isPending ? tc('saving') : isNew ? tc('create') : tc('save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
