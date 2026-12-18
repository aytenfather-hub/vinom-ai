'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { AlertTriangle, Copy, KeyRound, Loader2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field, Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/controls';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useApiKeyActions, useApiKeys } from '@/lib/api/settings';
import type { PublicApiKey } from './types';
import { apiKeyCreateSchema } from './schemas';
import { SectionHeader, SectionSkeleton, SettingsCard, apiErrorKey, useCopy, useErrorText, useToastError } from './kit';
import { fmtDate, fmtNumber, fmtRelative } from '@/lib/utils';

function CreateKeyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = useTranslations('settings');
  const err = useErrorText();
  const copy = useCopy();
  const { create } = useApiKeyActions();
  const [name, setName] = React.useState('');
  const [nameErr, setNameErr] = React.useState<string>();
  const [secret, setSecret] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => { if (!open) { setName(''); setNameErr(undefined); setSecret(null); setCopied(false); } }, [open]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = apiKeyCreateSchema.safeParse({ name });
    if (!r.success) { setNameErr(r.error.issues[0]?.message); return; }
    try {
      const res = await create.mutateAsync(r.data.name);
      setSecret(res.secret);
      toast.success(t('apiKeys.created'));
    } catch (x) { setNameErr(apiErrorKey(x)); }
  };
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && secret && !copied && !window.confirm(t('apiKeys.closeWarning'))) return; onOpenChange(v); }}>
      <DialogContent size="sm" data-testid="api-key-dialog">
        <DialogHeader>
          <DialogTitle>{secret ? t('apiKeys.secretTitle') : t('apiKeys.create')}</DialogTitle>
          <DialogDescription>{secret ? t('apiKeys.secretBody') : t('apiKeys.createHint')}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {secret ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 rounded-md border border-line bg-surface-2 p-2 ps-3">
                <code className="min-w-0 flex-1 break-all font-mono text-[13px] text-text" dir="ltr" data-testid="api-key-secret">{secret}</code>
                <Button size="sm" onClick={() => { copy(secret); setCopied(true); }} data-testid="api-key-copy"><Copy />{t('copy')}</Button>
              </div>
              <p className="flex items-start gap-2 t-caption text-warning"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{t('apiKeys.onceWarning')}</p>
            </div>
          ) : (
            <form id="key-form" onSubmit={submit} noValidate>
              <Field label={t('apiKeys.name')} htmlFor="key-name" error={err(nameErr)}>
                <Input id="key-name" value={name} maxLength={40} autoFocus placeholder={t('apiKeys.namePlaceholder')} onChange={(e) => { setName(e.target.value); setNameErr(undefined); }} aria-invalid={!!nameErr} data-testid="api-key-name" />
              </Field>
            </form>
          )}
        </DialogBody>
        <DialogFooter>
          {secret ? <Button variant="primary" onClick={() => onOpenChange(false)} data-testid="api-key-done">{t('apiKeys.savedIt')}</Button> : (
            <>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
              <Button type="submit" form="key-form" variant="primary" disabled={create.isPending} data-testid="api-key-create">{create.isPending ? <Loader2 className="animate-spin" /> : null}{t('apiKeys.createShort')}</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ApiKeysSection() {
  const t = useTranslations('settings');
  const locale = useLocale();
  const toastError = useToastError();
  const keys = useApiKeys();
  const { revoke } = useApiKeyActions();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [toRevoke, setToRevoke] = React.useState<PublicApiKey | null>(null);
  const header = <SectionHeader title={t('nav.api-keys')} description={t('apiKeys.subtitle')} actions={<Button variant="primary" onClick={() => setCreateOpen(true)} data-testid="new-api-key"><Plus />{t('apiKeys.create')}</Button>} />;
  if (keys.isLoading) return <>{header}<SectionSkeleton rows={2} /></>;
  const items = keys.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      {header}
      <SettingsCard bodyClassName="px-0 pt-0 pb-0 md:px-0 md:pb-0" testId="api-keys">
        {items.length === 0 ? (
          <div className="p-4 md:p-6"><EmptyState icon="spark" title={t('apiKeys.empty')} description={t('apiKeys.emptyHint')} /></div>
        ) : (
          <ul className="flex flex-col" data-testid="api-keys-list">
            {items.map((k) => {
              const revoked = !!k.revokedAt;
              return (
                <li key={k.id} className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-4 first:border-t-0 md:px-6" data-testid="api-key-row">
                  <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-2 text-text-muted"><KeyRound className="size-4" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="t-label text-text">{k.name}</span>
                      {revoked ? <Badge variant="danger">{t('apiKeys.revoked')}</Badge> : <Badge variant="success">{t('apiKeys.active')}</Badge>}
                    </div>
                    <p className="mt-0.5 font-mono text-[12px] text-text-muted" dir="ltr">{k.prefix}••••••••</p>
                    <p className="mt-0.5 t-caption text-text-muted">
                      {t('apiKeys.createdAt', { date: fmtDate(k.createdAt, locale) })} · {revoked ? t('apiKeys.revokedAt', { date: fmtDate(k.revokedAt!, locale) }) : k.lastUsedAt ? t('apiKeys.lastUsed', { when: fmtRelative(k.lastUsedAt, locale) }) : t('apiKeys.neverUsed')}
                    </p>
                  </div>
                  {!revoked ? (
                    <div className="flex w-full items-center gap-3 sm:w-auto">
                      <div className="min-w-32 flex-1 sm:w-36">
                        <div className="mb-1 flex justify-between t-caption text-text-muted"><span>{t('apiKeys.usage')}</span><span className="font-mono" dir="ltr">{fmtNumber(k.usedThisMonth, locale)}/{fmtNumber(k.monthlyLimit, locale)}</span></div>
                        <Progress value={(k.usedThisMonth / Math.max(1, k.monthlyLimit)) * 100} tone="text" />
                      </div>
                      <Button size="sm" variant="danger" onClick={() => setToRevoke(k)} data-testid={`revoke-${k.id}`}>{t('apiKeys.revoke')}</Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </SettingsCard>
      <SettingsCard title={t('apiKeys.usageTitle')} description={t('apiKeys.usageHint')}>
        <pre className="no-scrollbar overflow-x-auto rounded-md bg-surface-2 p-3 font-mono text-[12px] leading-relaxed text-text" dir="ltr">{`curl https://api.vinomai.com/v1/generations \\
  -H "Authorization: Bearer $VINOM_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"tool":"image.create","prompt":"desert at golden hour","params":{"model":"ember-image-2"}}'`}</pre>
      </SettingsCard>
      <CreateKeyDialog open={createOpen} onOpenChange={setCreateOpen} />
      <ConfirmDialog
        open={!!toRevoke}
        onOpenChange={(v) => { if (!v) setToRevoke(null); }}
        title={t('apiKeys.revokeTitle')}
        description={toRevoke ? t('apiKeys.revokeBody', { name: toRevoke.name }) : ''}
        confirmLabel={t('apiKeys.revoke')}
        cancelLabel={t('cancel')}
        danger
        pending={revoke.isPending}
        onConfirm={async () => { if (!toRevoke) return; try { await revoke.mutateAsync(toRevoke.id); toast.success(t('apiKeys.revokedToast')); setToRevoke(null); } catch (e) { toastError(e); } }}
      />
    </div>
  );
}
