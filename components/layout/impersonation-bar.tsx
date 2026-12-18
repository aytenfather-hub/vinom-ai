'use client';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api/client';
import { useMe } from '@/lib/api/hooks';

/** Shown while an admin is impersonating a user (support). Every impersonation is in the audit log. */
export function ImpersonationBar() {
  const t = useTranslations('admin');
  const { data: me } = useMe();
  const stop = async () => { await api('/api/admin/impersonate', { method: 'DELETE' }); window.location.href = '/admin/users'; };
  return (
    <div className="flex items-center justify-center gap-3 bg-warning px-3 py-1.5 t-label text-ink">
      {t('impersonating', { name: me?.profile.displayName ?? '' })}
      <button type="button" onClick={stop} className="rounded-sm bg-ink px-2 py-0.5 text-bone">{t('stopImpersonating')}</button>
    </div>
  );
}
