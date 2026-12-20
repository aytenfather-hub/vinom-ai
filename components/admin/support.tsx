'use client';
import { DemoOnly } from '@/components/providers/demo-only';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Send } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { Segmented, Select } from '@/components/ui/controls';
import { Skeleton } from '@/components/ui/card';
import { Avatar } from '@/components/ui/avatar';
import { useAdmin, useAdminAction, type AdminTicket, type Staff } from '@/lib/api/admin';
import { cn } from '@/lib/utils';
import { ErrorState, Mono, PageHeader, SearchInput, StatusBadge, When } from './kit';

type Data = { items: AdminTicket[]; counts: { open: number; pending: number; closed: number }; staff: Staff[] };
const NONE = '__none';

export function SupportPage() {
  const t = useTranslations('admin.support');
  const tc = useTranslations('admin.common');
  const sp = useSearchParams();
  const [status, setStatus] = React.useState<'' | 'open' | 'pending' | 'closed'>('');
  const [q, setQ] = React.useState('');
  const [sel, setSel] = React.useState<string | null>(sp.get('ticket'));
  const query = useAdmin<Data>('tickets', { status, q });
  const d = query.data;
  const ticket = d?.items.find((x) => x.id === sel) ?? null;
  React.useEffect(() => {
    // desktop: auto-select the first ticket
    if (!sel && d?.items.length && window.matchMedia('(min-width: 1024px)').matches) setSel(d.items[0].id);
  }, [d, sel]);

  return (
    <div>
      <PageHeader title={t('title')} description={t('subtitle')} />
      <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className={cn('flex min-w-0 flex-col gap-3', sel && 'max-lg:hidden')}>
          <Segmented
            ariaLabel={tc('status')}
            value={status}
            onChange={setStatus}
            layoutId="ticket-status"
            className="w-full"
            options={[
              { value: '', label: tc('all') },
              { value: 'open', label: <>{tc('statusShort.open')} <span className="font-mono text-[11px] text-text-muted">{d?.counts.open ?? ''}</span></> },
              { value: 'pending', label: <>{tc('statusShort.pending')} <span className="font-mono text-[11px] text-text-muted">{d?.counts.pending ?? ''}</span></> },
              { value: 'closed', label: <>{tc('statusShort.closed')} <span className="font-mono text-[11px] text-text-muted">{d?.counts.closed ?? ''}</span></> },
            ]}
          />
          <SearchInput value={q} onChange={setQ} className="sm:w-full" />
          {query.isError ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : !d ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-md" />) : (
            <ul className="flex flex-col gap-1.5" data-testid="ticket-list">
              {d.items.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => setSel(x.id)} className={cn('flex w-full flex-col gap-1 rounded-md border p-3 text-start transition-colors', sel === x.id ? 'border-line bg-surface-2' : 'border-transparent bg-surface-1 hover:bg-surface-2')} aria-current={sel === x.id}>
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className="truncate t-label">{x.subject}</span>
                      <StatusBadge status={x.priority} />
                    </span>
                    <span className="flex w-full items-center justify-between gap-2 t-caption text-text-muted">
                      <span className="truncate">{x.customer.displayName}</span>
                      <span className="flex shrink-0 items-center gap-1.5"><StatusBadge status={x.status} /><When iso={x.lastAt} relative /></span>
                    </span>
                  </button>
                </li>
              ))}
              {!d.items.length ? <li className="py-8 text-center t-body text-text-muted">{t('empty')}</li> : null}
            </ul>
          )}
        </div>
        <div className={cn('min-w-0', !sel && 'max-lg:hidden')}>
          {ticket ? <Thread ticket={ticket} staff={d?.staff ?? []} onBack={() => setSel(null)} /> : (
            <div className="grid h-full min-h-60 place-items-center rounded-lg border border-dashed border-line t-body text-text-muted">{sel && !d ? <Skeleton className="h-60 w-full" /> : t('pick')}</div>
          )}
        </div>
      </div>
    </div>
  );
}

function Thread({ ticket, staff, onBack }: { ticket: AdminTicket; staff: Staff[]; onBack: () => void }) {
  const t = useTranslations('admin.support');
  const tc = useTranslations('admin.common');
  const [body, setBody] = React.useState('');
  React.useEffect(() => setBody(''), [ticket.id]);
  const patch = useAdminAction<Record<string, unknown>>((b) => ({ path: `tickets/${ticket.id}`, method: 'PATCH', body: b }));
  const reply = useAdminAction<{ body: string; close: boolean }>((b) => ({ path: `tickets/${ticket.id}`, body: b }), { success: (_r, v) => (v.close ? t('repliedClosed') : t('replied')) });
  const send = (close: boolean) => body.trim() && reply.mutate({ body: body.trim(), close }, { onSuccess: () => setBody('') });
  return (
    <section className="flex min-w-0 flex-col rounded-lg border border-line bg-surface-1" data-testid="ticket-thread">
      <header className="flex flex-col gap-3 border-b border-line p-4">
        <div className="flex items-start gap-2">
          <Button size="icon-sm" variant="ghost" className="lg:hidden" onClick={onBack} aria-label={t('back')}><ArrowLeft className="rtl:-scale-x-100" /></Button>
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-semibold">{ticket.subject}</h2>
            <p className="mt-0.5 t-caption text-text-muted"><Link href={`/admin/users/${ticket.userId}`} className="hover:text-text hover:underline">{ticket.customer.displayName}</Link> · <span dir="ltr">{ticket.email}</span> · <Mono>{ticket.id}</Mono></p>
          </div>
          {ticket.status !== 'closed' ? <Button size="sm" variant="outline" onClick={() => patch.mutate({ status: 'closed' })} data-testid="ticket-close"><CheckCircle2 />{t('close')}</Button>
            : <Button size="sm" variant="outline" onClick={() => patch.mutate({ status: 'open' })}>{t('reopen')}</Button>}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Select ariaLabel={tc('status')} value={ticket.status} onValueChange={(v) => patch.mutate({ status: v })} options={(['open', 'pending', 'closed'] as const).map((s) => ({ value: s, label: `${tc('status')}: ${tc(`statusShort.${s}`)}` }))} className="h-9" />
          <Select ariaLabel={t('priority')} value={ticket.priority} onValueChange={(v) => patch.mutate({ priority: v })} options={(['low', 'normal', 'high'] as const).map((s) => ({ value: s, label: `${t('priority')}: ${t(`priorities.${s}`)}` }))} className="h-9" />
          <Select ariaLabel={t('assignee')} value={ticket.assignee ?? NONE} onValueChange={(v) => patch.mutate({ assignee: v === NONE ? null : v })} options={[{ value: NONE, label: `${t('assignee')}: ${t('unassigned')}` }, ...staff.map((s) => ({ value: s.id, label: `${t('assignee')}: ${s.name}` }))]} className="h-9" />
        </div>
      </header>
      <ol className="flex max-h-[52dvh] flex-col gap-3 overflow-y-auto p-4">
        {ticket.messages.map((m, i) => (
          <li key={i} className={cn('flex max-w-[85%] gap-2', m.from === 'staff' && 'ms-auto flex-row-reverse')}>
            <Avatar seed={m.author} name={m.author} size={28} />
            <div className={cn('min-w-0 rounded-md px-3 py-2', m.from === 'staff' ? 'bg-surface-3' : 'bg-surface-2')}>
              <div className="mb-0.5 flex items-center gap-2 t-caption text-text-muted"><span className="font-semibold text-text">{m.author}</span>{m.from === 'staff' ? <span>· {t('staff')}</span> : null}<When iso={m.at} relative /></div>
              <p dir="auto" className="whitespace-pre-wrap text-start t-body">{m.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <form className="flex flex-col gap-2 border-t border-line p-4" onSubmit={(e) => { e.preventDefault(); send(false); }}>
        <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('replyPlaceholder')} aria-label={t('reply')} maxLength={4000} data-testid="ticket-reply" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DemoOnly><span className="t-caption text-text-muted">{t('mockNote')}</span></DemoOnly>
          <div className="flex gap-2">
            <Button variant="outline" disabled={!body.trim() || reply.isPending} onClick={() => send(true)}>{t('sendClose')}</Button>
            <Button type="submit" variant="secondary" disabled={!body.trim() || reply.isPending} data-testid="ticket-send"><Send className="rtl:-scale-x-100" />{t('send')}</Button>
          </div>
        </div>
      </form>
    </section>
  );
}
