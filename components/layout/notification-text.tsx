'use client';
import { useLocale, useTranslations } from 'next-intl';
import { changelog } from '@/lib/content/changelog';
import type { Notification } from '@/lib/types';

/** Kinds whose body is text written by another user (shown as-is, never translated). */
const UGC_BODY = new Set(['comment_reply', 'follow', 'content_removed', 'content_warning']);

/** Renders a notification localized by kind (server stores kind + a data body). */
export function NotificationText({ n }: { n: Notification }) {
  const t = useTranslations('notifications');
  const locale = useLocale() as 'en' | 'ar';
  const byKind = n.title === n.kind;
  const title = byKind ? t(`kinds.${n.kind}.title`) : n.title;
  let value = n.body;
  if (byKind && n.kind === 'product_update') {
    const entry = changelog.find((c) => c.id === n.body);
    if (entry) value = entry.title[locale] ?? entry.title.en;
  }
  const body = byKind ? t(`kinds.${n.kind}.body`, { value }) : n.body;
  const ugc = byKind && UGC_BODY.has(n.kind);
  return (
    <>
      <span className="block t-label text-text">{title}</span>
      <span className="block truncate t-caption text-text-muted" dir={ugc ? 'auto' : undefined} data-ugc={ugc ? '' : undefined}>{body}</span>
    </>
  );
}
