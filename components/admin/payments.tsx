'use client';
import { DemoOnly } from '@/components/providers/demo-only';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Undo2 } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/controls';
import { Tabs } from '@/components/ui/tabs';
import { useAdmin, useAdminAction, type AdminDispute, type AdminInvoice, type DisputeStatus } from '@/lib/api/admin';
import { DataTable, ErrorState, FilterSelect, KpiCard, Mono, PageHeader, ReasonDialog, SearchInput, StatusBadge, Toolbar, When, usd, type Column } from './kit';
import { UserCell } from './users';
import { useSystemText } from '@/lib/i18n/system-text';

type Data = { invoices: AdminInvoice[]; disputes: AdminDispute[]; totals: { paid: number; refunded: number; disputed: number } };
const DISPUTE: DisputeStatus[] = ['needs_response', 'under_review', 'won', 'lost'];

export function PaymentsPage() {
  const t = useTranslations('admin.payments');
  const tc = useTranslations('admin.common');
  const sys = useSystemText();
  const locale = useLocale();
  const [tab, setTab] = React.useState<'payments' | 'disputes'>('payments');
  const [status, setStatus] = React.useState('');
  const [q, setQ] = React.useState('');
  const query = useAdmin<Data>('payments', { status, q });
  const [refund, setRefund] = React.useState<AdminInvoice | null>(null);
  const doRefund = useAdminAction<{ id: string; reason: string }, { reversedCredits: number }>((v) => ({ path: `payments/${v.id}`, body: { action: 'refund', reason: v.reason } }), {
    success: (r) => (r.reversedCredits ? t('refundedCredits', { n: r.reversedCredits }) : t('refunded')),
  });
  const dispute = useAdminAction<{ id: string; status: DisputeStatus }>((v) => ({ path: `payments/${v.id}`, body: { action: 'dispute', status: v.status } }), { success: t('disputeUpdated') });
  const d = query.data;

  const cols: Column<AdminInvoice>[] = [
    { key: 'num', header: t('col.number'), cell: (i) => <Mono className="text-text">{i.number}</Mono> },
    { key: 'customer', header: t('col.customer'), cell: (i) => <Link href={`/admin/users/${i.userId}`} onClick={(e) => e.stopPropagation()}><UserCell name={i.customer.displayName} sub={i.email} seed={i.customer.avatarSeed} /></Link> },
    { key: 'desc', header: t('col.description'), cell: (i) => <span className="line-clamp-1 max-w-[240px]">{sys(i.description)}</span> },
    { key: 'amount', header: t('col.amount'), cell: (i) => <span className="font-mono text-[13px]">{usd(i.amountUsd, locale)}</span> },
    { key: 'status', header: tc('status'), cell: (i) => <StatusBadge status={i.status} /> },
    { key: 'date', header: tc('date'), cell: (i) => <When iso={i.createdAt} /> },
    { key: 'actions', header: <span className="sr-only">{tc('actions')}</span>, cell: (i) => i.status === 'paid' || i.status === 'disputed' ? <Button size="sm" variant="outline" onClick={() => setRefund(i)} data-testid={`refund-${i.number}`}><Undo2 />{t('refund')}</Button> : null },
  ];
  const dcols: Column<AdminDispute>[] = [
    { key: 'num', header: t('col.number'), cell: (x) => <Mono className="text-text">{x.invoice?.number ?? x.invoiceId}</Mono> },
    { key: 'customer', header: t('col.customer'), cell: (x) => x.invoice ? <UserCell name={x.invoice.customer.displayName} seed={x.invoice.customer.avatarSeed} /> : '—' },
    { key: 'amount', header: t('col.amount'), cell: (x) => <span className="font-mono text-[13px]">{x.invoice ? usd(x.invoice.amountUsd, locale) : '—'}</span> },
    { key: 'reason', header: t('col.reason'), cell: (x) => x.reason },
    { key: 'opened', header: t('col.opened'), cell: (x) => <When iso={x.openedAt} /> },
    { key: 'status', header: tc('status'), cell: (x) => (
      <Select ariaLabel={t('disputeStatus')} value={x.status} onValueChange={(v) => dispute.mutate({ id: x.invoiceId, status: v as DisputeStatus })} options={DISPUTE.map((s) => ({ value: s, label: t(`dispute.${s}`) }))} className="h-9 w-44" />
    ) },
  ];

  return (
    <div>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <KpiCard label={t('totals.paid')} value={d ? usd(d.totals.paid, locale, 0) : '–'} />
        <KpiCard label={t('totals.refunded')} value={d ? usd(d.totals.refunded, locale, 0) : '–'} />
        <KpiCard label={t('totals.disputed')} value={d ? usd(d.totals.disputed, locale, 0) : '–'} tone={d && d.totals.disputed > 0 ? 'warning' : undefined} />
      </div>
      <Tabs className="mb-4" value={tab} onChange={setTab} layoutId="pay-tabs" items={[{ value: 'payments', label: t('tabs.payments'), count: d?.invoices.length }, { value: 'disputes', label: t('tabs.disputes'), count: d?.disputes.length }]} />
      {query.isError ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : tab === 'payments' ? (
        <>
          <Toolbar>
            <SearchInput value={q} onChange={setQ} placeholder={t('search')} />
            <FilterSelect label={tc('status')} value={status} onChange={setStatus} options={(['paid', 'refunded', 'disputed', 'open'] as const).map((s) => ({ value: s, label: tc(`statusShort.${s}`) }))} />
          </Toolbar>
          <DataTable testId="admin-payments-table" columns={cols} rows={d?.invoices} rowKey={(i) => i.id} loading={query.isLoading} minWidth={980} />
        </>
      ) : (
        <DataTable columns={dcols} rows={d?.disputes} rowKey={(x) => x.invoiceId} loading={query.isLoading} empty={t('noDisputes')} minWidth={860} />
      )}
      <DemoOnly><p className="mt-3 t-caption text-text-muted">{t('mockNote')}</p></DemoOnly>
      <ReasonDialog
        open={!!refund}
        onOpenChange={(v) => !v && setRefund(null)}
        title={t('refundTitle', { number: refund?.number ?? '' })}
        description={refund ? t('refundBody', { amount: usd(refund.amountUsd, locale), name: refund.customer.displayName }) : undefined}
        confirmLabel={t('refund')}
        danger
        pending={doRefund.isPending}
        onConfirm={(reason) => { if (refund) return doRefund.mutateAsync({ id: refund.id, reason }).then(() => setRefund(null)).catch(() => undefined); }}
      />
    </div>
  );
}
