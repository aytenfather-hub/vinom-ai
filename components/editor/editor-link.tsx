'use client';
import { useTranslations } from 'next-intl';
import { Clapperboard } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { useFeature } from '@/lib/api/catalog';

/** Entry to /app/editor — appended at the end of the Edit hub header, only while `studio.video_editor` is on. */
export function EditorLink() {
  const on = useFeature('studio.video_editor');
  const t = useTranslations('editor');
  if (!on) return null;
  return (
    <Link href="/app/editor" className="mt-4 inline-flex items-center gap-2 rounded-md border border-line px-3 py-2 t-label text-text hover:bg-surface-2" data-testid="edit-hub-editor-link">
      <Clapperboard className="size-4" />{t('openEditor')}
    </Link>
  );
}
