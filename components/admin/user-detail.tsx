'use client';
import { pathPrefix } from '@/i18n/routing';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowLeft, Ban, Coins, LogIn, PauseCircle, PlayCircle } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Field } from '@/components/ui/input';
import { Segmented, Select } from '@/components/ui/controls';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Credits } from '@/components/ui/spark';
import { Skeleton } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';
import { plans } from '@/config/plans';
import { useAdmin, useAdminAction, type AdminGeneration, type UserDetail } from '@/lib/api/admin';
import { fmtNumber, isOpenEnded, l10n } from '@/lib/utils';
import type { LedgerEntry, PlanId } from '@/lib/types';
import { DataTable, ErrorState, Mono, PageHeader, ReasonDialog, Section, StatusBadge, When, usd } from './kit';
import { PlanName } from './users';
import { GenerationDialog, generationColumns } from './generations';
import { useSystemText } from '@/lib/i18n/system-text';

type Tab = 'overview' | 'ledger' | 'generations' | 'billing' | 'audit';

export function UserDetailPage({ id }: { id: string }) {
  const t = useTranslations('admin.users');
  const tc = useTranslations('admin.common');
  const tg = useTranslations('admin.generations');
  const sys = useSystemText();
  const locale = useLocale();
  const q = useAdmin<UserDetail>(`users/${id}`);
  const [tab, setTab] = React.useState<Tab>('overview');
  const [adjustOpen, setAdjustOpen] = React.useState(false);
  const [sign, setSign] = React.useState<'+' | '-'>('+');
  const [amount, setAmount] = React.useState('100');
  const [statusAction, setStatusAction] = React.useState<null | 'suspended' | 'banned' | 'active'>(null);
  const [impOpen, setImpOpen] = React.useState(false);
  const [plan, setPlan] = React.useState<PlanId | ''>('');
  const [planOpen, setPlanOpen] = React.useState(false);
  const [gen, setGen] = React.useState<AdminGeneration | null>(null);

  const adjust = useAdminAction<{ delta: number; reason: string }, { balance: number }>((v) => ({ path: `users/${id}/credits`, body: v }), {
    success: (r) => t('adjust.done', { balance: fmtNumber(r.balance, locale) }),
  });
  const patch = useAdminAction<{ planId?: string; status?: string; reason?: string }>((v) => ({ path: `users/${id}`, method: 'PATCH', body: v }));
  const impersonate = useAdminAction<void, { redirect: string }>(() => ({ path: 'impersonate', body: { userId: id } }), { silent: true });

  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data;
  const amt = Math.floor(Number(amount));
  const amountValid = Number.isFinite(amt) && amt > 0 && amt <= 100000;

  const ledgerCols = [
    { key: 'date', header: tc('date'), cell: (l: LedgerEntry) => <When iso={l.createdAt} /> },
    { key: 'kind', header: t('ledger.kind'), cell: (l: LedgerEntry) => <Badge variant={l.kind === 'admin_adjust' ? 'pro' : l.kind === 'refund' ? 'success' : 'neutral'}>{t(`ledger.kinds.${l.kind}`)}</Badge> },
    { key: 'desc', header: t('ledger.description'), cell: (l: LedgerEntry) => <span className="line-clamp-1 max-w-[360px]">{sys(l.description)}</span> },
    { key: 'amount', header: t('ledger.amount'), cell: (l: LedgerEntry) => <span className={l.amount > 0 ? 'inline-flex items-center gap-0.5 font-mono text-success' : 'inline-flex items-center gap-0.5 font-mono text-text'} dir="ltr">{l.amount > 0 ? '+' : '−'}<Credits value={Math.abs(l.amount)} /></span> },
    { key: 'after', header: t('ledger.balanceAfter'), cell: (l: LedgerEntry) => <Credits value={l.balanceAfter} className="text-text-muted" /> },
    { key: 'status', header: tc('status'), cell: (l: LedgerEntry) => <StatusBadge status={l.status} /> },
  ];

  return (
    <div>
      <Link href="/admin/users" className="mb-3 inline-flex items-center gap-1.5 t-label text-text-muted hover:text-text"><ArrowLeft className="size-4 rtl:-scale-x-100" />{t('back')}</Link>
      {!d ? <Skeleton className="h-28 rounded-lg" /> : (
        <PageHeader
          title={
            <span className="flex min-w-0 items-center gap-3 normal-case">
              <Avatar seed={d.user.avatarSeed} name={d.user.displayName} size={48} />
              <span className="min-w-0">
                <span className="block truncate">{d.user.displayName}</span>
                <span className="mt-1 flex flex-wrap items-center gap-1.5 font-sans text-[13px] font-normal tracking-normal text-text-muted" dir="ltr">@{d.user.username} · {d.user.email}</span>
              </span>
            </span>
          }
          actions={
            <>
              <Button variant="secondary" onClick={() => setAdjustOpen(true)} data-testid="admin-adjust-credits"><Coins />{t('actions.adjust')}</Button>
              {d.user.role !== 'admin' && d.user.status === 'active' ? <Button variant="secondary" onClick={() => setImpOpen(true)} data-testid="admin-impersonate"><LogIn className="rtl:-scale-x-100" />{t('actions.impersonate')}</Button> : null}
              {d.user.role !== 'admin' ? (
                d.user.status === 'active' ? (
                  <>
                    <Button variant="outline" onClick={() => setStatusAction('suspended')} data-testid="admin-suspend"><PauseCircle />{t('actions.suspend')}</Button>
                    <Button variant="danger" onClick={() => setStatusAction('banned')} data-testid="admin-ban"><Ban />{t('actions.ban')}</Button>
                  </>
                ) : <Button variant="secondary" onClick={() => setStatusAction('active')} data-testid="admin-reactivate"><PlayCircle />{t('actions.reactivate')}</Button>
              ) : null}
            </>
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={d.user.status} />
            {d.user.role === 'admin' ? <StatusBadge status="admin" /> : null}
            <Badge variant="outline"><PlanName id={d.user.planId} /></Badge>
            {d.user.demo ? <span className="demo-badge">{tc('demo')}</span> : null}
          </div>
        </PageHeader>
      )}

      <Tabs<Tab>
        className="mb-4"
        value={tab}
        onChange={setTab}
        layoutId="user-tabs"
        items={[
          { value: 'overview', label: t('tabs.overview') },
          { value: 'ledger', label: t('tabs.ledger'), count: d?.ledger.length },
          { value: 'generations', label: t('tabs.generations'), count: d?.generationCount },
          { value: 'billing', label: t('tabs.billing'), count: d ? d.invoices.length + d.tickets.length : undefined },
          { value: 'audit', label: t('tabs.audit'), count: d?.audit.length },
        ]}
      />

      {d && tab === 'overview' ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Section title={t('wallet.title')}>
            <Credits value={fmtNumber(d.wallet?.balance ?? 0, locale)} className="text-[32px] leading-none" />
            <dl className="mt-3 grid grid-cols-2 gap-2 t-caption">
              <div><dt className="text-text-muted">{t('wallet.held')}</dt><dd><Credits value={d.wallet?.held ?? 0} /></dd></div>
              <div><dt className="text-text-muted">{t('wallet.lifetime')}</dt><dd><Credits value={fmtNumber(d.wallet?.lifetimeSpent ?? 0, locale)} /></dd></div>
            </dl>
            <Button variant="outline" size="sm" className="mt-4" onClick={() => setAdjustOpen(true)}><Coins />{t('actions.adjust')}</Button>
          </Section>
          <Section title={t('plan.title')}>
            <div className="flex items-baseline gap-2"><span className="text-[20px] font-semibold"><PlanName id={d.plan.id} /></span><span className="t-caption text-text-muted">{d.subscription ? t(`plan.interval.${d.subscription.interval}`) : ''}</span></div>
            <p className="mt-1 t-caption text-text-muted">{d.subscription && isOpenEnded(d.subscription.currentPeriodEnd) ? t('plan.noEndDate') : d.subscription ? t('plan.renews', { date: new Date(d.subscription.currentPeriodEnd).toLocaleDateString(locale === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-US') }) : ''}</p>
            <div className="mt-4 flex items-end gap-2">
              <Field label={t('plan.change')} className="flex-1">
                <Select ariaLabel={t('plan.change')} value={plan || d.plan.id} onValueChange={(v) => setPlan(v as PlanId)} options={plans.map((p) => ({ value: p.id, label: l10n(p.name, locale) }))} />
              </Field>
              <Button variant="secondary" disabled={!plan || plan === d.plan.id || patch.isPending} onClick={() => setPlanOpen(true)} data-testid="admin-save-plan">{tc('save')}</Button>
            </div>
          </Section>
          <Section title={t('profile.title')}>
            <dl className="grid gap-2 t-caption">
              <Row k={t('profile.id')} v={<Mono>{d.user.id}</Mono>} />
              <Row k={t('profile.joined')} v={<When iso={d.user.createdAt} />} />
              <Row k={t('profile.lastSeen')} v={<When iso={d.user.lastSeenAt} relative />} />
              <Row k={t('profile.verified')} v={d.emailVerified ? tc('yes') : tc('no')} />
              <Row k={t('profile.twoFactor')} v={d.twoFactorEnabled ? tc('on') : tc('off')} />
              <Row k={t('profile.identities')} v={d.identities.join(', ') || '—'} />
              <Row k={t('profile.followers')} v={<span className="font-mono">{fmtNumber(d.profile?.followers ?? 0, locale)}</span>} />
            </dl>
            {d.profile?.bio ? <p className="mt-3 t-caption text-text-muted">{d.profile.bio}</p> : null}
          </Section>
        </div>
      ) : null}

      {d && tab === 'ledger' ? <DataTable columns={ledgerCols} rows={d.ledger} rowKey={(l) => l.id} testId="admin-user-ledger" empty={t('ledger.empty')} /> : null}
      {d && tab === 'generations' ? <DataTable columns={generationColumns(tg, locale, false)} rows={d.generations} rowKey={(g) => g.id} onRowClick={setGen} /> : null}
      {d && tab === 'billing' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Section title={t('billing.invoices')}>
            <ul className="divide-y divide-line">
              {d.invoices.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-2 py-2 t-caption">
                  <span className="min-w-0"><Mono className="text-text">{i.number}</Mono> <span className="text-text-muted">· {sys(i.description)}</span></span>
                  <span className="flex shrink-0 items-center gap-2"><span className="font-mono">{usd(i.amountUsd, locale)}</span><StatusBadge status={i.status} /></span>
                </li>
              ))}
              {!d.invoices.length ? <li className="py-2 t-caption text-text-muted">{t('billing.noInvoices')}</li> : null}
            </ul>
          </Section>
          <Section title={t('billing.tickets')}>
            <ul className="divide-y divide-line">
              {d.tickets.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-2 py-2 t-caption">
                  <Link href={`/admin/support?ticket=${x.id}`} className="min-w-0 truncate hover:underline">{x.subject}</Link>
                  <StatusBadge status={x.status} />
                </li>
              ))}
              {!d.tickets.length ? <li className="py-2 t-caption text-text-muted">{t('billing.noTickets')}</li> : null}
            </ul>
          </Section>
        </div>
      ) : null}
      {d && tab === 'audit' ? (
        <Section title={t('tabs.audit')}>
          <ul className="divide-y divide-line">
            {d.audit.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 t-caption">
                <span className="min-w-0"><Mono className="text-text">{a.action}</Mono> <span className="text-text-muted">{a.details}</span></span>
                <When iso={a.createdAt} relative />
              </li>
            ))}
            {!d.audit.length ? <li className="py-2 t-caption text-text-muted">{t('noAudit')}</li> : null}
          </ul>
        </Section>
      ) : null}

      <ReasonDialog
        open={adjustOpen}
        onOpenChange={setAdjustOpen}
        title={t('adjust.title')}
        description={d ? t('adjust.description', { name: d.user.displayName, balance: fmtNumber(d.wallet?.balance ?? 0, locale) }) : undefined}
        confirmLabel={amountValid ? t('adjust.confirm', { delta: `${sign === '+' ? '+' : '−'}${amt}` }) : t('actions.adjust')}
        pending={adjust.isPending}
        disabled={!amountValid}
        testId="admin-adjust-dialog"
        onConfirm={(reason) => adjust.mutateAsync({ delta: sign === '+' ? amt : -amt, reason }).then(() => { setAdjustOpen(false); setAmount('100'); }).catch(() => undefined)}
      >
        <div className="flex items-end gap-2">
          <Segmented ariaLabel={t('adjust.direction')} value={sign} onChange={setSign} options={[{ value: '+', label: t('adjust.add') }, { value: '-', label: t('adjust.remove') }]} />
          <Field label={t('adjust.amount')} className="flex-1">
            <Input type="number" inputMode="numeric" min={1} max={100000} value={amount} onChange={(e) => setAmount(e.target.value)} className="font-mono" data-testid="adjust-amount" />
          </Field>
        </div>
      </ReasonDialog>

      <ReasonDialog
        open={planOpen}
        onOpenChange={setPlanOpen}
        title={t('plan.confirmTitle')}
        description={d && plan ? t('plan.confirmDescription', { name: d.user.displayName, from: l10n(d.plan.name, locale), to: l10n(plans.find((x) => x.id === plan)!.name, locale) }) : undefined}
        confirmLabel={tc('save')}
        required
        pending={patch.isPending}
        testId="admin-plan-dialog"
        onConfirm={(reason) => patch.mutateAsync({ planId: plan || undefined, reason }).then(() => { setPlanOpen(false); setPlan(''); q.refetch(); }).catch(() => undefined)}
      />

      <ReasonDialog
        open={!!statusAction}
        onOpenChange={(v) => !v && setStatusAction(null)}
        title={statusAction ? t(`status.${statusAction}.title`) : ''}
        description={statusAction ? t(`status.${statusAction}.description`) : undefined}
        confirmLabel={statusAction ? t(`status.${statusAction}.confirm`) : ''}
        danger={statusAction === 'banned'}
        required={statusAction !== 'active'}
        pending={patch.isPending}
        onConfirm={(reason) => patch.mutateAsync({ status: statusAction!, reason: reason || undefined }).then(() => setStatusAction(null)).catch(() => undefined)}
      />

      <ConfirmDialog
        open={impOpen}
        onOpenChange={setImpOpen}
        title={t('impersonate.title')}
        description={d ? t('impersonate.description', { name: d.user.displayName }) : undefined}
        confirmLabel={t('impersonate.confirm')}
        cancelLabel={tc('cancel')}
        pending={impersonate.isPending}
        onConfirm={() => impersonate.mutate(undefined, { onSuccess: () => { window.location.href = `${pathPrefix(locale)}/app`; } })}
      />
      <GenerationDialog gen={gen} onOpenChange={(v) => !v && setGen(null)} />
    </div>
  );
}

function Row({ k, v }: { k: React.ReactNode; v: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-3"><dt className="text-text-muted">{k}</dt><dd className="min-w-0 truncate text-end">{v}</dd></div>;
}
