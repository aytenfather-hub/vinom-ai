'use client';
import { useTranslations } from 'next-intl';
import type { Notification } from '@/lib/types';

/** Renders a notification localized by kind (server stores kind + a data body). */
export function NotificationText({ n }: { n: Notification }) {
  const t = useTranslations('notifications');
  const title = n.title === n.kind ? t(`kinds.${n.kind}.title`) : n.title;
  const body = n.title === n.kind ? t(`kinds.${n.kind}.body`, { value: n.body }) : n.body;
  return (
    <>
      <span className="block t-label text-text">{title}</span>
      <span className="block truncate t-caption text-text-muted">{body}</span>
    </>
  );
}
