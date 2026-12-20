'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, CheckCheck, MessageCircle, MoreHorizontal, Receipt, Settings, ShieldAlert, Sparkles, Trash2, UserPlus, Mail, MailOpen } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Tabs } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Spark } from '@/components/ui/spark';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/ui/menu';
import { NotificationText } from '@/components/layout/notification-text';
import { PageHeader } from '@/components/library/page-header';
import { useNotificationList, useNotificationMutations } from '@/lib/api/library';
import { cn, fmtDate } from '@/lib/utils';
import type { Notification } from '@/lib/types';

import { useSessionState } from '@/lib/use-session-state';
const kindIcon: Record<Notification['kind'], { icon: React.ReactNode; tone: string }> = {
  generation_done: { icon: <CheckCircle2 />, tone: 'text-success' },
  generation_failed: { icon: <AlertTriangle />, tone: 'text-danger' },
  low_credits: { icon: <Spark />, tone: 'text-warning' },
  invoice: { icon: <Receipt />, tone: 'text-text-muted' },
  comment_reply: { icon: <MessageCircle />, tone: 'text-text-muted' },
  product_update: { icon: <Sparkles />, tone: 'text-ultra' },
  follow: { icon: <UserPlus />, tone: 'text-text-muted' },
  content_removed: { icon: <ShieldAlert />, tone: 'text-danger' },
  content_warning: { icon: <AlertTriangle />, tone: 'text-warning' },
};

function dayKey(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function NotificationsView() {
  const t = useTranslations('notifications');
  const locale = useLocale();
  const [tab, setTab] = useSessionState<'all' | 'unread'>('tab', 'all');
  const q = useNotificationList(tab === 'unread');
  const m = useNotificationMutations();
  const items = q.data?.items ?? [];
  const unread = q.data?.unreadCount ?? 0;

  const groups = React.useMemo(() => {
    const now = new Date();
    const today = dayKey(now.toISOString());
    const yesterday = dayKey(new Date(now.getTime() - 864e5).toISOString());
    const out: { key: string; label: string; items: Notification[] }[] = [];
    for (const n of items) {
      const k = dayKey(n.createdAt);
      let g = out.find((x) => x.key === k);
      if (!g) {
        const label = k === today ? t('groups.today') : k === yesterday ? t('groups.yesterday') : fmtDate(n.createdAt, locale, { weekday: 'long', month: 'long', day: 'numeric' });
        g = { key: k, label, items: [] };
        out.push(g);
      }
      g.items.push(n);
    }
    return out;
  }, [items, locale, t]);

  return (
    <div className="container-page max-w-3xl py-8 md:py-10" data-testid="notifications-page">
      <PageHeader title={t('title')} subtitle={t('subtitle')} actions={
        <>
          <Button variant="ghost" size="icon" asChild><Link href="/app/settings/notifications" aria-label={t('settings')}><Settings /></Link></Button>
          <Button variant="secondary" disabled={!unread || m.mark.isPending} onClick={() => m.mark.mutate({ all: true, read: true }, { onSuccess: () => toast.success(t('markedAll')) })} data-testid="notifications-mark-all">
            <CheckCheck />{t('markAll')}
          </Button>
        </>
      } />

      <Tabs className="mt-6" value={tab} onChange={setTab} layoutId="ntf-tabs"
        items={[{ value: 'all', label: t('filters.all'), count: q.data?.total }, { value: 'unread', label: t('filters.unread'), count: unread }]} />

      <div className="mt-4">
        {q.isLoading ? (
          <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : items.length === 0 ? (
          <EmptyState icon={tab === 'unread' ? 'success' : 'spark'} title={tab === 'unread' ? t('empty.unread') : t('empty.all')} description={tab === 'unread' ? t('empty.unreadBody') : t('empty.allBody')} />
        ) : (
          <div className="space-y-6" data-testid="notifications-list">
            {groups.map((g) => (
              <section key={g.key} aria-labelledby={`ng-${g.key}`}>
                <h2 id={`ng-${g.key}`} className="mb-2 t-caption font-semibold uppercase tracking-wide text-text-muted">{g.label}</h2>
                <ul className="overflow-hidden rounded-lg border border-line bg-surface-1">
                  {g.items.map((n, i) => <Item key={n.id} n={n} first={i === 0} />)}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Item({ n, first }: { n: Notification; first: boolean }) {
  const t = useTranslations('notifications');
  const locale = useLocale();
  const m = useNotificationMutations();
  const k = kindIcon[n.kind] ?? kindIcon.product_update;
  const time = fmtDate(n.createdAt, locale, { hour: 'numeric', minute: '2-digit' });
  return (
    <li className={cn('group relative flex items-start gap-3 px-3 py-3 sm:px-4', !first && 'border-t border-line', !n.read && 'bg-surface-2/50')} data-testid="notification-item" data-read={n.read || undefined}>
      <span className={cn('mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 [&_svg]:size-4', k.tone)} aria-hidden>{k.icon}</span>
      <Link href={n.href ?? '/app/notifications'} onClick={() => { if (!n.read) m.mark.mutate({ ids: [n.id], read: true }); }}
        className="min-w-0 flex-1 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ultra after:absolute after:inset-0 after:content-['']" data-testid="notification-link">
        <NotificationText n={n} />
        <span className="[unicode-bidi:plaintext] rtl:text-right mt-1 block t-caption text-text-muted">{time}</span>
      </Link>
      <div className="relative z-10 flex shrink-0 items-center gap-1">
        {!n.read ? <span className="size-2 rounded-full bg-ember" aria-label={t('filters.unread')} role="img" /> : null}
        <Menu>
          <MenuTrigger className="grid size-9 place-items-center rounded-md text-text-muted hover:bg-surface-3 hover:text-text" aria-label={t('actions')} data-testid="notification-menu">
            <MoreHorizontal className="size-4" />
          </MenuTrigger>
          <MenuContent>
            {n.read ? (
              <MenuItem onSelect={() => m.mark.mutate({ ids: [n.id], read: false })} data-testid="notification-unread"><Mail />{t('markUnread')}</MenuItem>
            ) : (
              <MenuItem onSelect={() => m.mark.mutate({ ids: [n.id], read: true })} data-testid="notification-read"><MailOpen />{t('markRead')}</MenuItem>
            )}
            <MenuSeparator />
            <MenuItem onSelect={() => m.remove.mutate([n.id], { onSuccess: () => toast.success(t('removed')) })} className="text-danger"><Trash2 className="!text-danger" />{t('remove')}</MenuItem>
          </MenuContent>
        </Menu>
      </div>
    </li>
  );
}
