'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { z } from 'zod';
import { Mail, Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/controls';
import { useMe } from '@/lib/api/hooks';
import { useUpdatePreferences } from '@/lib/api/settings';
import type { Preferences } from '@/lib/types';
import { NOTIFICATION_KINDS, preferencesPatchSchema } from './schemas';
import { SaveBar, SectionHeader, SectionSkeleton, SettingsCard, useSaver, useSettingsForm, useUnsavedGuard } from './kit';

const notifSchema = preferencesPatchSchema.shape.notifications.unwrap();
type NotifForm = z.infer<typeof notifSchema>;
type Kind = (typeof NOTIFICATION_KINDS)[number];

const GROUPS: { key: string; kinds: Kind[] }[] = [
  { key: 'generations', kinds: ['generation_done', 'generation_failed'] },
  { key: 'credits', kinds: ['low_credits', 'invoice'] },
  { key: 'community', kinds: ['follow', 'comment_reply'] },
  { key: 'product', kinds: ['product_update'] },
];

export function NotificationsSection() {
  const t = useTranslations('settings');
  const save = useSaver();
  const { data: me } = useMe();
  const update = useUpdatePreferences();
  const source = React.useMemo<NotifForm | undefined>(() => {
    if (!me) return undefined;
    const n = me.preferences.notifications as Partial<Preferences['notifications']>;
    return Object.fromEntries(NOTIFICATION_KINDS.map((k) => [k, { email: !!n[k]?.email, inApp: n[k]?.inApp ?? true }])) as NotifForm;
  }, [me]);
  const form = useSettingsForm<NotifForm>(source, notifSchema);
  const guard = useUnsavedGuard(form.dirty);
  if (!form.values) return <><SectionHeader title={t('nav.notifications')} description={t('notifications.subtitle')} /><SectionSkeleton /></>;
  const v = form.values;
  const setCh = (k: Kind, ch: 'email' | 'inApp', on: boolean) => form.set(k, { ...v[k], [ch]: on });
  const allEmailOff = NOTIFICATION_KINDS.every((k) => !v[k].email);
  const onSave = async () => {
    const data = form.validate();
    if (!data) return;
    const r = await save(() => update.mutateAsync({ notifications: data }), { success: t('notifications.saved') });
    if (r) form.commit(data);
  };

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader
        title={t('nav.notifications')}
        description={t('notifications.subtitle')}
        actions={<Button size="sm" variant="outline" onClick={() => form.setValues(Object.fromEntries(NOTIFICATION_KINDS.map((k) => [k, { ...v[k], email: allEmailOff }])) as NotifForm)} data-testid="toggle-all-email">{allEmailOff ? t('notifications.allEmailOn') : t('notifications.allEmailOff')}</Button>}
      />
      {GROUPS.map((g) => (
        <SettingsCard key={g.key} title={t(`notifications.groups.${g.key}`)}>
          <div className="mb-1 flex justify-end gap-4 pe-0.5 t-caption text-text-muted" aria-hidden>
            <span className="inline-flex w-10 justify-center"><Mail className="size-4" /></span>
            <span className="inline-flex w-10 justify-center"><Bell className="size-4" /></span>
          </div>
          <ul className="flex flex-col">
            {g.kinds.map((k) => (
              <li key={k} className="flex items-center justify-between gap-3 border-t border-line py-3.5 first:border-t-0 first:pt-1 last:pb-0">
                <div className="min-w-0">
                  <p className="t-label text-text">{t(`notifications.kinds.${k}.title`)}</p>
                  <p className="mt-0.5 t-caption text-text-muted">{t(`notifications.kinds.${k}.hint`)}</p>
                </div>
                <div className="flex shrink-0 gap-4">
                  <Switch checked={v[k].email} onCheckedChange={(c) => setCh(k, 'email', c)} aria-label={`${t(`notifications.kinds.${k}.title`)} — ${t('notifications.email')}`} data-testid={`notif-${k}-email`} />
                  <Switch checked={v[k].inApp} onCheckedChange={(c) => setCh(k, 'inApp', c)} aria-label={`${t(`notifications.kinds.${k}.title`)} — ${t('notifications.inApp')}`} data-testid={`notif-${k}-inapp`} />
                </div>
              </li>
            ))}
          </ul>
        </SettingsCard>
      ))}
      <p className="t-caption text-text-muted">{t('notifications.legend')}</p>
      <SaveBar dirty={form.dirty} saving={update.isPending} onSave={onSave} onDiscard={form.reset} />
      {guard}
    </div>
  );
}
