'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { ArrowLeft, Download, ExternalLink } from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAdmin } from '@/lib/api/admin';
import { DataTable, ErrorState, Mono, PageHeader, SearchInput, Section, StatusBadge, Toolbar, When, type Column } from './kit';

/** Dispute evidence (chargebacks): every checkout order, and per order everything we can show Stripe or a bank. */

type OrderRow = { id: string; userId: string; email: string | null; kind: string; product: string; amountMinor: number; currency: string; status: string; livemode: boolean; createdAt: string; firstUsedAt: string | null };
type Evidence = {
  order: {
    id: string; userId: string; kind: string; planId: string | null; interval: string | null; packId: string | null; credits: number; amountMinor: number; currency: string;
    status: string; livemode: boolean; createdAt: string; paidAt: string | null; stripeSessionId: string | null; paymentRef: string | null; receiptUrl: string | null; termsVersion: string; termsUrl: string;
  };
  user: { id: string; email: string | null; name: string | null; createdAt: string | null; deleted: boolean };
  consent: { at: string; checked: boolean; text: string; textVersion: string; locale: string; termsVersion: string; ip: string | null; userAgent: string | null; legacy?: boolean } | null;
  signup: { source: string; at: string; termsVersion: string; privacyVersion: string; text: string; locale: string; ip: string | null; userAgent: string | null }[];
  documents: { id: string; kind: string; number: string; issuedAt: string; totalMinor: number; currency: string; receiptUrl: string | null }[];
  firstUse: { at: string; capturedAt: string | null; generationId: string; tool: string | null; model: string | null; credits: number | null; recordedAt: string } | null;
};

const money = (minor: number, currency: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(minor / 100);

export function OrdersPage() {
  const t = useTranslations('admin.orders');
  const tc = useTranslations('admin.common');
  const router = useRouter();
  const [q, setQ] = React.useState('');
  const query = useAdmin<{ orders: OrderRow[] }>('orders', { q });
  const cols: Column<OrderRow>[] = [
    { key: 'id', header: t('col.order'), cell: (o) => <Mono className="text-text">{o.id.slice(0, 8)}</Mono> },
    { key: 'customer', header: t('col.customer'), cell: (o) => <span className="line-clamp-1 max-w-[220px]" dir="ltr">{o.email ?? o.userId}</span> },
    { key: 'product', header: t('col.product'), cell: (o) => <span className="line-clamp-1 max-w-[220px]" dir="ltr" lang="en">{o.product}</span> },
    { key: 'amount', header: t('col.amount'), cell: (o) => <span className="font-mono text-[13px]" dir="ltr">{money(o.amountMinor, o.currency)}</span> },
    { key: 'status', header: tc('status'), cell: (o) => <span className="flex items-center gap-1.5"><StatusBadge status={o.status} />{!o.livemode ? <Badge variant="warning">{t('test')}</Badge> : null}</span> },
    { key: 'used', header: t('col.firstUse'), cell: (o) => (o.firstUsedAt ? <When iso={o.firstUsedAt} /> : <span className="text-text-muted">{t('notUsed')}</span>) },
    { key: 'date', header: tc('date'), cell: (o) => <When iso={o.createdAt} /> },
  ];
  return (
    <div>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <Toolbar><SearchInput value={q} onChange={setQ} placeholder={t('search')} testId="admin-orders-search" /></Toolbar>
      {query.isError ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : (
        <DataTable testId="admin-orders-table" columns={cols} rows={query.data?.orders} rowKey={(o) => o.id} loading={query.isLoading} empty={t('empty')} minWidth={960} onRowClick={(o) => router.push(`/admin/orders/${o.id}`)} />
      )}
      <p className="mt-3 t-caption text-text-muted">{t('retention')}</p>
    </div>
  );
}

function Rows({ rows }: { rows: [React.ReactNode, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-[minmax(140px,200px)_1fr]">
      {rows.map(([k, v], i) => (
        <React.Fragment key={i}>
          <dt className="t-caption text-text-muted sm:pt-0.5">{k}</dt>
          <dd className="min-w-0 break-words t-body text-text">{v ?? '—'}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

function Ext({ href, children }: { href: string; children?: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 break-all text-ember underline underline-offset-4" dir="ltr">
      <span className="min-w-0 break-all">{children ?? href}</span><ExternalLink className="size-3.5 shrink-0" aria-hidden />
    </a>
  );
}

export function OrderEvidencePage({ id }: { id: string }) {
  const t = useTranslations('admin.orders');
  const query = useAdmin<{ evidence: Evidence }>(`orders/${id}`);
  const ev = query.data?.evidence;
  // evidence times are shown the same way in both languages (and as in the PDF): ISO, UTC, to the second
  const at = (iso: string | null | undefined) => (iso ? <time dateTime={iso} dir="ltr" className="font-mono text-[13px]">{new Date(iso).toISOString().replace('T', ' ').slice(0, 19)} UTC</time> : '—');
  const mono = (s: string | null | undefined) => (s ? <Mono className="text-[13px] text-text">{s}</Mono> : '—');

  return (
    <div>
      <Link href="/admin/orders" className="mb-3 inline-flex items-center gap-1.5 t-label text-text-muted hover:text-text"><ArrowLeft className="size-4 rtl:-scale-x-100" />{t('back')}</Link>
      <PageHeader
        title={t('detailTitle')}
        description={<span dir="ltr" className="font-mono text-[13px]">{id}</span>}
        actions={
          <Button asChild variant="primary" data-testid="order-evidence-pdf">
            <a href={`/api/admin/orders/${id}/pdf`} download><Download />{t('exportPdf')}</a>
          </Button>
        }
      />
      {query.isError ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : !ev ? <div className="h-64 animate-pulse rounded-lg bg-surface-2" /> : (
        <div className="grid gap-4 lg:grid-cols-2" data-testid="order-evidence">
          <Section title={t('sec.order')}>
            <Rows rows={[
              [t('f.product'), <span key="p" dir="ltr">{ev.order.kind === 'subscription' ? `${ev.order.planId} · ${ev.order.interval === 'year' ? 'yearly' : 'monthly'} · ${ev.order.credits.toLocaleString('en')} ✦/mo` : `${ev.order.packId} · ${ev.order.credits.toLocaleString('en')} ✦`}</span>],
              [t('f.amount'), <span key="a" dir="ltr" className="font-mono">{money(ev.order.amountMinor, ev.order.currency)}</span>],
              [t('f.status'), <span key="s" className="flex items-center gap-1.5"><StatusBadge status={ev.order.status} />{!ev.order.livemode ? <Badge variant="warning">{t('test')}</Badge> : null}</span>],
              [t('f.created'), at(ev.order.createdAt)],
              [t('f.paid'), at(ev.order.paidAt)],
              [t('f.session'), mono(ev.order.stripeSessionId)],
              [t('f.payment'), mono(ev.order.paymentRef)],
              [t('f.receipt'), ev.order.receiptUrl ? <Ext href={ev.order.receiptUrl}>{t('openReceipt')}</Ext> : '—'],
              [t('f.terms'), <Ext key="t" href={ev.order.termsUrl}>{ev.order.termsVersion}</Ext>],
            ]} />
          </Section>

          <Section title={t('sec.customer')}>
            <Rows rows={[
              [t('f.user'), <Link key="u" href={`/admin/users/${ev.user.id}`} className="underline underline-offset-4">{mono(ev.user.id)}</Link>],
              [t('f.email'), ev.user.email ? <span dir="ltr">{ev.user.email}</span> : ev.user.deleted ? t('deleted') : '—'],
              [t('f.name'), ev.user.name],
              [t('f.accountCreated'), at(ev.user.createdAt)],
            ]} />
          </Section>

          <Section title={t('sec.consent')}>
            {ev.consent ? (
              <Rows rows={[
                [t('f.ticked'), ev.consent.checked ? <Badge key="c" variant="success">{t('yes')}</Badge> : <Badge key="c" variant="danger">{t('no')}</Badge>],
                [t('f.time'), at(ev.consent.at)],
                [t('f.text'), <blockquote key="q" dir={ev.consent.locale === 'ar' ? 'rtl' : 'ltr'} className="border-s-2 border-ember ps-3 text-text">{ev.consent.text}</blockquote>],
                [t('f.textVersion'), mono(ev.consent.textVersion)],
                [t('f.terms'), mono(ev.consent.termsVersion)],
                [t('f.ip'), ev.consent.ip ? mono(ev.consent.ip) : ev.consent.legacy ? t('notLogged') : '—'],
                [t('f.ua'), ev.consent.userAgent ? <span key="ua" dir="ltr" className="font-mono text-[12px] text-text-muted">{ev.consent.userAgent}</span> : '—'],
              ]} />
            ) : <p className="t-body text-text-muted">—</p>}
          </Section>

          <Section title={t('sec.signup')}>
            {ev.signup.length === 0 ? <p className="t-body text-text-muted">{t('noSignup')}</p> : ev.signup.map((s, i) => (
              <div key={i} className="border-t border-line pt-3 first:border-0 first:pt-0">
                <Rows rows={[
                  [t('f.how'), s.source === 'signup_oauth' ? t('viaOauth') : t('viaEmail')],
                  [t('f.time'), at(s.at)],
                  [t('f.terms'), mono(`${s.termsVersion} / ${s.privacyVersion}`)],
                  [t('f.text'), <span key="x" dir={s.locale === 'ar' ? 'rtl' : 'ltr'}>{s.text}</span>],
                  [t('f.ip'), mono(s.ip)],
                  [t('f.ua'), s.userAgent ? <span key="ua" dir="ltr" className="font-mono text-[12px] text-text-muted">{s.userAgent}</span> : '—'],
                ]} />
              </div>
            ))}
          </Section>

          <Section title={t('sec.firstUse')}>
            {ev.firstUse ? (
              <Rows rows={[
                [t('f.firstUsed'), at(ev.firstUse.at)],
                [t('f.delivered'), at(ev.firstUse.capturedAt)],
                [t('f.generation'), mono(ev.firstUse.generationId)],
                [t('f.tool'), <span key="tl" dir="ltr">{[ev.firstUse.tool, ev.firstUse.model].filter(Boolean).join(' · ') || '—'}</span>],
                [t('f.credits'), ev.firstUse.credits == null ? '—' : <span key="cr" dir="ltr">✦ {ev.firstUse.credits}</span>],
              ]} />
            ) : <p className="t-body text-text-muted" data-testid="order-not-used">{t('notUsedLong')}</p>}
            <p className="mt-3 t-caption text-text-muted">{t('fifoRule')}</p>
          </Section>

          <Section title={t('sec.documents')}>
            {ev.documents.length === 0 ? <p className="t-body text-text-muted">{t('noDocs')}</p> : (
              <ul className="flex flex-col gap-2">
                {ev.documents.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="t-label">{d.kind === 'credit_note' ? t('refundRecord') : t('orderRecord')}</span>
                    <Mono className="text-text">{d.number}</Mono>
                    <span className="font-mono text-[13px]" dir="ltr">{money(d.totalMinor, d.currency)}</span>
                    <When iso={d.issuedAt} />
                    <a className="t-caption text-ember underline underline-offset-4" href={`/api/billing/documents/${d.id}/pdf`} target="_blank" rel="noopener">PDF</a>
                    {d.receiptUrl ? <Ext href={d.receiptUrl}>{t('openReceipt')}</Ext> : null}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      )}
      <p className="mt-4 t-caption text-text-muted">{t('retention')}</p>
    </div>
  );
}
