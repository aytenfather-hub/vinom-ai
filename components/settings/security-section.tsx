'use client';
import { pathPrefix } from '@/i18n/routing';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { useSearchParams } from 'next/navigation';
import { Copy, Download, Laptop, Loader2, LogOut, Monitor, ShieldAlert, ShieldCheck, ShieldOff, Smartphone } from 'lucide-react';
import { api } from '@/lib/api/client';
import { DemoModeContext } from '@/components/providers/providers';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field, Input } from '@/components/ui/input';
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useMe } from '@/lib/api/hooks';
import { useSessionActions, useSessions, useSettings, useTwoFactor } from '@/lib/api/settings';
import { totpCodeSchema } from './schemas';
import { encodeQr, qrPath } from './qr';
import { SectionHeader, SectionSkeleton, SettingRow, SettingsCard, apiErrorKey, downloadBlob, useCopy, useErrorText, useToastError } from './kit';
import { fmtRelative } from '@/lib/utils';

import { clearPrivateCaches } from '@/lib/sign-out';
function QrSvg({ text, label }: { text: string; label: string }) {
  const { d, size } = React.useMemo(() => qrPath(encodeQr(text)), [text]);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="size-44 rounded-md bg-bone" shapeRendering="crispEdges" data-testid="totp-qr">
      <path d={d} fill="var(--on-ember)" />
    </svg>
  );
}

function CodeInput({ value, onChange, invalid, autoFocus, id }: { value: string; onChange: (v: string) => void; invalid?: boolean; autoFocus?: boolean; id: string }) {
  return (
    <Input
      id={id}
      dir="ltr"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      autoFocus={autoFocus}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      placeholder="000000"
      className="h-12 max-w-56 text-center font-mono text-[22px] tracking-[0.4em]"
      aria-invalid={invalid}
      data-testid="totp-code"
    />
  );
}

function RecoveryCodes({ codes }: { codes: string[] }) {
  const t = useTranslations('settings');
  const copy = useCopy();
  return (
    <div className="flex flex-col gap-3">
      <ul className="grid grid-cols-2 gap-2 rounded-md border border-line bg-surface-2 p-3 font-mono text-[14px] text-text" dir="ltr" data-testid="recovery-codes">
        {codes.map((c) => <li key={c}>{c}</li>)}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => downloadBlob(new Blob([`VINOM AI — recovery codes\n${new Date().toISOString()}\n\n${codes.join('\n')}\n`], { type: 'text/plain' }), 'vinom-recovery-codes.txt')} data-testid="download-codes"><Download />{t('security.downloadCodes')}</Button>
        <Button size="sm" variant="ghost" onClick={() => copy(codes.join('\n'))}><Copy />{t('security.copyCodes')}</Button>
      </div>
      <p className="t-caption text-warning">{t('security.codesOnce')}</p>
    </div>
  );
}

/** Setup wizard: QR + manual key → verify 6 digits → recovery codes. */
function TwoFactorSetup({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = useTranslations('settings');
  const err = useErrorText();
  const copy = useCopy();
  const tfa = useTwoFactor();
  const demoMode = React.useContext(DemoModeContext);
  const [setup, setSetup] = React.useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = React.useState('');
  const [codeErr, setCodeErr] = React.useState<string>();
  const [codes, setCodes] = React.useState<string[] | null>(null);
  const started = React.useRef(false);

  React.useEffect(() => {
    if (!open) { started.current = false; setSetup(null); setCode(''); setCodeErr(undefined); setCodes(null); return; }
    if (started.current) return;
    started.current = true;
    tfa.mutateAsync({ action: 'setup' }).then((r) => { if (r.secret && r.uri) setSetup({ secret: r.secret, uri: r.uri }); }).catch((e) => { toast.error(err(apiErrorKey(e))); onOpenChange(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = totpCodeSchema.safeParse(code);
    if (!r.success) { setCodeErr(r.error.issues[0]?.message); return; }
    try {
      const res = await tfa.mutateAsync({ action: 'verify', code });
      setCodes(res.recoveryCodes ?? []);
      toast.success(t('security.enabled'));
    } catch (x) { setCodeErr(apiErrorKey(x)); }
  };
  const grouped = setup?.secret.match(/.{1,4}/g)?.join(' ') ?? '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" data-testid="totp-dialog">
        <DialogHeader>
          <DialogTitle>{codes ? t('security.saveCodesTitle') : t('security.setupTitle')}</DialogTitle>
          <DialogDescription>{codes ? t('security.saveCodesBody') : t('security.setupBody')}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {codes ? <RecoveryCodes codes={codes} /> : !setup ? (
            <div className="grid h-52 place-items-center"><Loader2 className="size-6 animate-spin text-text-muted" /></div>
          ) : (
            <form id="totp-form" onSubmit={verify} className="flex flex-col gap-5" noValidate>
              <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                <QrSvg text={setup.uri} label={t('security.qrLabel')} />
                <div className="flex min-w-0 flex-col gap-2">
                  <p className="t-label text-text">{t('security.step1')}</p>
                  <p className="t-caption text-text-muted">{t('security.manualKey')}</p>
                  <div className="flex items-center gap-1">
                    <code className="min-w-0 break-all rounded-sm bg-surface-2 px-2 py-1.5 font-mono text-[13px] text-text" dir="ltr" data-testid="totp-secret">{grouped}</code>
                    <Button size="icon-sm" variant="ghost" aria-label={t('security.copyKey')} onClick={() => copy(setup.secret)}><Copy /></Button>
                  </div>
                </div>
              </div>
              <Field label={t('security.step2')} htmlFor="totp-code" error={err(codeErr)} hint={demoMode ? t('security.demoHint') : undefined}>
                <CodeInput id="totp-code" value={code} onChange={(v) => { setCode(v); setCodeErr(undefined); }} invalid={!!codeErr} autoFocus />
              </Field>
            </form>
          )}
        </DialogBody>
        <DialogFooter>
          {codes ? (
            <Button variant="primary" onClick={() => onOpenChange(false)} data-testid="totp-done">{t('security.done')}</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
              <Button type="submit" form="totp-form" variant="primary" disabled={!setup || code.length !== 6 || tfa.isPending} data-testid="totp-verify">{tfa.isPending ? <Loader2 className="animate-spin" /> : null}{t('security.verify')}</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Asks for a current 6-digit code, then runs disable / regenerate. */
function CodePrompt({ action, onClose }: { action: 'disable' | 'regenerate' | null; onClose: () => void }) {
  const t = useTranslations('settings');
  const err = useErrorText();
  const tfa = useTwoFactor();
  const demoMode = React.useContext(DemoModeContext);
  const [code, setCode] = React.useState('');
  const [codeErr, setCodeErr] = React.useState<string>();
  const [codes, setCodes] = React.useState<string[] | null>(null);
  React.useEffect(() => { if (!action) { setCode(''); setCodeErr(undefined); setCodes(null); } }, [action]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!action) return;
    const r = totpCodeSchema.safeParse(code);
    if (!r.success) { setCodeErr(r.error.issues[0]?.message); return; }
    try {
      const res = await tfa.mutateAsync({ action, code });
      if (action === 'regenerate') { setCodes(res.recoveryCodes ?? []); toast.success(t('security.regenerated')); }
      else { toast.success(t('security.disabled')); onClose(); }
    } catch (x) { setCodeErr(apiErrorKey(x)); }
  };
  return (
    <Dialog open={!!action} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{action === 'disable' ? t('security.disableTitle') : t('security.regenerateTitle')}</DialogTitle>
          <DialogDescription>{codes ? t('security.saveCodesBody') : t('security.enterCode')}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {codes ? <RecoveryCodes codes={codes} /> : (
            <form id="code-prompt" onSubmit={submit} noValidate>
              <Field label={t('security.code')} htmlFor="prompt-code" error={err(codeErr)} hint={demoMode ? t('security.demoHint') : undefined}>
                <CodeInput id="prompt-code" value={code} onChange={(v) => { setCode(v); setCodeErr(undefined); }} invalid={!!codeErr} autoFocus />
              </Field>
            </form>
          )}
        </DialogBody>
        <DialogFooter>
          {codes ? <Button onClick={onClose}>{t('security.done')}</Button> : (
            <>
              <Button variant="ghost" onClick={onClose}>{t('cancel')}</Button>
              <Button type="submit" form="code-prompt" variant={action === 'disable' ? 'danger' : 'secondary'} disabled={code.length !== 6 || tfa.isPending} data-testid="code-prompt-submit">
                {action === 'disable' ? t('security.turnOff') : t('security.regenerate')}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const deviceIcon = (device: string) => (/iphone|android|pixel|mobile/i.test(device) ? Smartphone : /mac|book|laptop/i.test(device) ? Laptop : Monitor);

export function SecuritySection() {
  const t = useTranslations('settings');
  const locale = useLocale();
  const toastError = useToastError();
  const { data: me } = useMe();
  const { data: settings } = useSettings();
  const sessions = useSessions();
  const s = useSessionActions();
  const [setupOpen, setSetupOpen] = React.useState(false);
  const [prompt, setPrompt] = React.useState<'disable' | 'regenerate' | null>(null);
  const [confirmAll, setConfirmAll] = React.useState(false);
  const [confirmEverywhere, setConfirmEverywhere] = React.useState(false);
  const [leaving, setLeaving] = React.useState(false);
  const adminNeeds2fa = useSearchParams().get('require2fa') === 'admin';

  const signOutEverywhere = async () => {
    setLeaving(true);
    try {
      await api('/api/auth/logout', { body: { scope: 'global' } });
      await clearPrivateCaches();
      window.location.assign(`${pathPrefix(locale)}/login`);
    } catch (e) { toastError(e); setLeaving(false); }
  };

  if (!me || !settings) return <><SectionHeader title={t('nav.security')} description={t('security.subtitle')} /><SectionSkeleton /></>;
  const others = (sessions.data ?? []).filter((x) => !x.current).length;

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader title={t('nav.security')} description={t('security.subtitle')} />

      {adminNeeds2fa && !settings.twoFactorEnabled ? (
        <div role="alert" className="flex items-start gap-3 rounded-md border border-line bg-surface-2 p-4" data-testid="admin-needs-2fa">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" />
          <p className="t-body text-text">{t('security.adminNeeds2fa')}</p>
        </div>
      ) : null}

      <SettingsCard
        title={t('security.twoFactor')}
        description={t('security.twoFactorHint')}
        actions={settings.twoFactorEnabled ? <Badge variant="success"><ShieldCheck className="size-3" />{t('security.on')}</Badge> : <Badge variant="neutral"><ShieldOff className="size-3" />{t('security.off')}</Badge>}
        testId="security-2fa"
      >
        {settings.twoFactorEnabled ? (
          <div className="flex flex-col">
            <SettingRow label={t('security.recoveryCodes')} description={t('security.codesLeft', { n: settings.recoveryCodesLeft })} stack>
              <Button size="sm" onClick={() => setPrompt('regenerate')} data-testid="regenerate-codes">{t('security.regenerate')}</Button>
            </SettingRow>
            <SettingRow label={t('security.disableTitle')} description={t('security.disableHint')} stack>
              <Button size="sm" variant="danger" onClick={() => setPrompt('disable')} data-testid="disable-2fa">{t('security.turnOff')}</Button>
            </SettingRow>
          </div>
        ) : (
          <Button onClick={() => setSetupOpen(true)} data-testid="setup-2fa"><ShieldCheck />{t('security.setup')}</Button>
        )}
      </SettingsCard>

      <SettingsCard
        title={t('security.sessions')}
        description={t('security.sessionsHint')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={!others || s.revokeOthers.isPending} onClick={() => setConfirmAll(true)} data-testid="signout-others"><LogOut className="rtl:-scale-x-100" />{t('security.signOutOthers')}</Button>
            <Button size="sm" variant="danger" disabled={leaving} onClick={() => setConfirmEverywhere(true)} data-testid="signout-everywhere">{t('security.signOutEverywhere')}</Button>
          </div>
        }
        testId="security-sessions"
      >
        {sessions.isLoading ? <div className="h-24" /> : (
          <ul className="flex flex-col" data-testid="sessions-list">
            {(sessions.data ?? []).map((x) => {
              const Icon = deviceIcon(x.device);
              return (
                <li key={x.id} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0">
                  <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-2 text-text-muted"><Icon className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 t-label text-text">
                      <span className="truncate" dir="ltr">{x.device}</span>
                      {x.current ? <Badge variant="success">{t('security.thisDevice')}</Badge> : null}
                    </div>
                    <p className="t-caption text-text-muted">
                      {x.location || x.ip ? <><span dir="ltr">{[x.location, x.ip].filter(Boolean).join(' · ')}</span> · </> : null}{x.current ? t('security.activeNow') : fmtRelative(x.lastActiveAt, locale)}
                    </p>
                  </div>
                  {!x.current ? (
                    <Button size="sm" variant="ghost" onClick={async () => { try { await s.revoke.mutateAsync(x.id); toast.success(t('security.signedOut')); } catch (e) { toastError(e); } }} data-testid={`signout-${x.id}`}>
                      {t('security.signOut')}
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </SettingsCard>

      <TwoFactorSetup open={setupOpen} onOpenChange={setSetupOpen} />
      <CodePrompt action={prompt} onClose={() => setPrompt(null)} />
      <ConfirmDialog
        open={confirmEverywhere}
        onOpenChange={setConfirmEverywhere}
        title={t('security.signOutEverywhereTitle')}
        description={t('security.signOutEverywhereBody')}
        confirmLabel={t('security.signOutEverywhere')}
        cancelLabel={t('cancel')}
        danger
        pending={leaving}
        onConfirm={signOutEverywhere}
      />
      <ConfirmDialog
        open={confirmAll}
        onOpenChange={setConfirmAll}
        title={t('security.signOutOthersTitle')}
        description={t('security.signOutOthersBody', { n: others })}
        confirmLabel={t('security.signOutOthers')}
        cancelLabel={t('cancel')}
        danger
        pending={s.revokeOthers.isPending}
        onConfirm={async () => { try { const r = await s.revokeOthers.mutateAsync(); toast.success(t('security.signedOutOthers', { n: r.removed })); setConfirmAll(false); } catch (e) { toastError(e); } }}
      />
    </div>
  );
}
