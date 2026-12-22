'use client';
import { useIsDemo } from '@/components/providers/demo-only';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { AtSign, Download, Loader2, MailCheck, ShieldAlert, UserX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { Field, Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/controls';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useBlockActions, useBlocked, usePrivacyActions, useSettings } from '@/lib/api/settings';
import { SectionHeader, SectionSkeleton, SettingRow, SettingsCard, apiErrorKey, downloadBlob, useErrorText, useToastError } from './kit';
import { fmtDate } from '@/lib/utils';
import { DemoModeContext } from '@/components/providers/providers';

export function PrivacySection() {
  const t = useTranslations('settings');
  const locale = useLocale();
  const err = useErrorText();
  const toastError = useToastError();
  const { data: settings } = useSettings();
  const p = usePrivacyActions();
  const isDemo = useIsDemo(); // blocking users and wiping all generations are not built for real accounts yet
  const blocked = useBlocked(isDemo);
  const b = useBlockActions();
  const [downloading, setDownloading] = React.useState(false);
  const [blockName, setBlockName] = React.useState('');
  const [blockErr, setBlockErr] = React.useState<string>();
  const [wipeOpen, setWipeOpen] = React.useState(false);
  // real accounts: the JSON download is the export (GET, built from the database); the emailed archive is demo-only
  const demoMode = React.useContext(DemoModeContext);
  if (!settings) return <><SectionHeader title={t('nav.privacy')} description={t('privacy.subtitle')} /><SectionSkeleton /></>;

  const download = async () => {
    setDownloading(true);
    try {
      const res = await fetch('/api/settings/privacy/export', { credentials: 'same-origin', cache: 'no-store' });
      if (res.status === 429) { toast.error(t('privacy.exportRateLimited')); return; }
      if (!res.ok) throw new Error(String(res.status));
      downloadBlob(await res.blob(), `vinom-my-data-${new Date().toISOString().slice(0, 10)}.json`);
      toast.success(t('privacy.downloaded'));
    } catch { toast.error(err('generic')); } finally { setDownloading(false); }
  };
  const toggle = async (k: 'optOutTraining' | 'hideFromCommunity', v: boolean) => {
    try { await p.update.mutateAsync({ [k]: v }); toast.success(t('privacy.updated')); } catch (e) { toastError(e); }
  };
  const block = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = blockName.trim().replace(/^@/, '');
    if (!name) { setBlockErr('required'); return; }
    try { await b.block.mutateAsync(name); toast.success(t('privacy.blockedToast', { name })); setBlockName(''); setBlockErr(undefined); }
    catch (x) { setBlockErr(apiErrorKey(x)); }
  };

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader title={t('nav.privacy')} description={t('privacy.subtitle')} />

      <SettingsCard title={t('privacy.export')} description={t('privacy.exportHint')} testId="privacy-export">
        <div className="flex flex-wrap gap-2">
          <Button onClick={download} disabled={downloading} data-testid="download-data">{downloading ? <Loader2 className="animate-spin" /> : <Download />}{t('privacy.downloadJson')}</Button>
          {demoMode ? (
            <Button variant="outline" onClick={async () => { try { await p.requestExport.mutateAsync(); toast.success(t('privacy.requested')); } catch (e) { toastError(e); } }} disabled={p.requestExport.isPending} data-testid="request-export">
              {t('privacy.emailArchive')}
            </Button>
          ) : null}
        </div>
        {settings.exportRequestedAt ? (
          <p className="mt-3 inline-flex items-start gap-2 t-caption text-success" data-testid="export-requested"><MailCheck className="mt-px size-3.5 shrink-0" />{t('privacy.requestedOn', { date: fmtDate(settings.exportRequestedAt, locale, { dateStyle: 'medium', timeStyle: 'short' }) })}</p>
        ) : null}
      </SettingsCard>

      <SettingsCard title={t('privacy.controls')}>
        <SettingRow label={t('privacy.training')} description={t('privacy.trainingHint')} htmlFor="pv-train">
          <Switch id="pv-train" checked={settings.optOutTraining} disabled={p.update.isPending} onCheckedChange={(c) => toggle('optOutTraining', c)} data-testid="optout-training" />
        </SettingRow>
        <SettingRow label={t('privacy.community')} description={t('privacy.communityHint')} htmlFor="pv-comm">
          <Switch id="pv-comm" checked={settings.hideFromCommunity} disabled={p.update.isPending} onCheckedChange={(c) => toggle('hideFromCommunity', c)} data-testid="hide-community" />
        </SettingRow>
      </SettingsCard>

      {isDemo ? <SettingsCard title={t('privacy.blocked')} description={t('privacy.blockedHint')} testId="privacy-blocked">
        <form onSubmit={block} className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start" noValidate>
          <Field htmlFor="block-user" error={err(blockErr)} className="flex-1">
            <div className="relative">
              <AtSign className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
              <Input id="block-user" dir="ltr" className="ps-9 text-start" placeholder="username" value={blockName} onChange={(e) => { setBlockName(e.target.value); setBlockErr(undefined); }} aria-label={t('privacy.blockUser')} aria-invalid={!!blockErr} data-testid="block-username" />
            </div>
          </Field>
          <Button type="submit" disabled={!blockName.trim() || b.block.isPending} data-testid="block-submit"><UserX />{t('privacy.block')}</Button>
        </form>
        {blocked.isLoading ? <div className="h-10" /> : (blocked.data?.length ?? 0) === 0 ? <p className="t-body text-text-muted">{t('privacy.noBlocked')}</p> : (
          <ul className="flex flex-col" data-testid="blocked-list">
            {blocked.data!.map((u) => (
              <li key={u.userId} className="flex items-center gap-3 border-t border-line py-2.5 first:border-t-0">
                <Avatar seed={u.avatarSeed} name={u.displayName} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="truncate t-label text-text">{u.displayName}</p>
                  <p className="t-caption text-text-muted" dir="ltr">@{u.username}</p>
                </div>
                <Button size="sm" variant="ghost" onClick={async () => { try { await b.unblock.mutateAsync(u.userId); toast.success(t('privacy.unblocked', { name: u.username })); } catch (e) { toastError(e); } }} data-testid={`unblock-${u.username}`}>{t('privacy.unblock')}</Button>
              </li>
            ))}
          </ul>
        )}
      </SettingsCard> : null}

      {isDemo ? (
      <SettingsCard title={<span className="inline-flex items-center gap-2 text-danger"><ShieldAlert className="size-4" />{t('account.dangerZone')}</span>} className="border-[color-mix(in_oklab,var(--danger)_35%,var(--line))]">
        <SettingRow label={t('privacy.wipe')} description={t('privacy.wipeHint')} stack>
          <Button size="sm" variant="danger" onClick={() => setWipeOpen(true)} data-testid="wipe-generations">{t('privacy.wipeButton')}</Button>
        </SettingRow>
      </SettingsCard>
      ) : null}

      <ConfirmDialog
        open={wipeOpen}
        onOpenChange={setWipeOpen}
        title={t('privacy.wipeTitle')}
        description={t('privacy.wipeBody')}
        typeToConfirm="DELETE"
        confirmLabel={t('privacy.wipeButton')}
        cancelLabel={t('cancel')}
        danger
        pending={p.deleteGenerations.isPending}
        onConfirm={async () => { try { const r = await p.deleteGenerations.mutateAsync(); toast.success(t('privacy.wiped', { n: r.deleted })); setWipeOpen(false); } catch (e) { toastError(e); } }}
      />
    </div>
  );
}
