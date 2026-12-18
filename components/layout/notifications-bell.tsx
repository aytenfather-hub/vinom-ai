'use client';
import { useLocale, useTranslations } from 'next-intl';
import { Bell } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/menu';
import { useMarkNotificationsRead, useMe, useNotifications } from '@/lib/api/hooks';
import { cn, fmtRelative } from '@/lib/utils';
import { NotificationText } from './notification-text';

export function NotificationsBell() {
  const t = useTranslations('notifications');
  const locale = useLocale();
  const { data: me } = useMe();
  const { data: items } = useNotifications();
  const mark = useMarkNotificationsRead();
  const unread = me?.unreadNotifications ?? 0;
  return (
    <Popover>
      <PopoverTrigger className="relative grid size-9 place-items-center rounded-md text-text-muted hover:bg-surface-2 hover:text-text" aria-label={t('title')} data-testid="notifications-bell">
        <Bell className="size-[18px]" />
        {unread > 0 && <span className="absolute end-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-ember px-1 font-mono text-[10px] font-bold leading-4 text-on-ember">{unread > 9 ? '9+' : unread}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,380px)] p-0">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="t-label">{t('title')}</span>
          <button type="button" className="t-caption text-ember-ink hover:underline disabled:opacity-50" disabled={!unread} onClick={() => mark.mutate({ all: true })}>{t('markAll')}</button>
        </div>
        <ul className="max-h-[60dvh] overflow-y-auto">
          {(items ?? []).slice(0, 8).map((n) => (
            <li key={n.id}>
              <Link href={n.href ?? '/app/notifications'} onClick={() => !n.read && mark.mutate({ ids: [n.id] })} className={cn('flex gap-3 px-4 py-3 hover:bg-surface-2', !n.read && 'bg-surface-2/50')}>
                <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-ember')} />
                <span className="min-w-0 flex-1">
                  <NotificationText n={n} />
                  <span className="mt-1 block t-caption text-text-muted">{fmtRelative(n.createdAt, locale)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/app/notifications" className="block border-t border-line px-4 py-3 text-center t-label text-text-muted hover:text-text">{t('viewAll')}</Link>
      </PopoverContent>
    </Popover>
  );
}
