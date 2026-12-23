'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Eye, EyeOff, Loader2, MailCheck, ShieldAlert } from 'lucide-react';
import { useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field, Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/dialog';
import { AppleIcon, GoogleIcon } from '@/components/ui/icon';
import { useMe } from '@/lib/api/hooks';
import { DemoModeContext } from '@/components/providers/providers';
import { useAccountActions, useSettings } from '@/lib/api/settings';
import { emailSchema, passwordChangeSchema, passwordStrength } from './schemas';
import { SectionHeader, SectionSkeleton, SettingRow, SettingsCard, apiErrorKey, useErrorText, useToastError, useUnsavedGuard } from './kit';
import { cn, fmtDate, fmtRelative } from '@/lib/utils';

function PasswordInput({ id, value, onChange, invalid, autoComplete, testId }: { id: string; value: string; onChange: (v: string) => void; invalid?: boolean; autoComplete: string; testId?: string }) {
  const t = useTranslations('settings');
  const [show, setShow] = React.useState(false);
  return (
    <div className="relative">
      <Input id={id} type={show ? 'text' : 'password'} dir="ltr" className="pe-11 text-start" value={value} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid} data-testid={testId} />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute end-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-sm text-text-muted hover:text-text" aria-label={show ? t('account.hidePassword') : t('account.showPassword')}>
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

export function StrengthMeter({ value }: { value: string }) {
  const t = useTranslations('settings');
  const s = value ? passwordStrength(value) : 0;
  const tone = s <= 1 ? 'bg-danger' : s === 2 ? 'bg-warning' : 'bg-success';
  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden>
        {[1, 2, 3, 4].map((i) => <span key={i} className={cn('h-1.5 rounded-full', value && i <= Math.max(1, s) ? tone : 'bg-surface-3')} />)}
      </div>
      <span className="w-20 text-end t-caption text-text-muted">{value ? t(`account.strength.${s}`) : ''}</span>
    </div>
  );
}

export function AccountSection() {
  const t = useTranslations('settings');
  const locale = useLocale();
  const err = useErrorText();
  const toastError = useToastError();
  const qc = useQueryClient();
  const router = useRouter();
  const { data: me } = useMe();
  const { data: settings } = useSettings();
  const a = useAccountActions();
  const demoMode = React.useContext(DemoModeContext);

  const [email, setEmail] = React.useState('');
  const [emailErr, setEmailErr] = React.useState<string>();
  const [pw, setPw] = React.useState({ current: '', next: '', confirm: '' });
  const [pwErr, setPwErr] = React.useState<Record<string, string>>({});
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [busyProvider, setBusyProvider] = React.useState<string | null>(null);
  const guard = useUnsavedGuard(!!email || !!pw.current || !!pw.next || !!pw.confirm);

  if (!me || !settings) return <><SectionHeader title={t('nav.account')} description={t('account.subtitle')} /><SectionSkeleton /></>;

  const sendEmail = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const r = emailSchema.safeParse({ email });
    if (!r.success) { setEmailErr(r.error.issues[0]?.message); return; }
    try {
      await a.requestEmail.mutateAsync(r.data.email);
      setEmail(''); setEmailErr(undefined);
      toast.success(t('account.emailSent', { email: r.data.email }));
    } catch (x) { setEmailErr(apiErrorKey(x)); }
  };
  const resend = async () => {
    if (!settings.pendingEmail) return;
    try { await a.requestEmail.mutateAsync(settings.pendingEmail); toast.success(t('account.emailSent', { email: settings.pendingEmail })); } catch (x) { toastError(x); }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = passwordChangeSchema.safeParse(pw);
    if (!r.success) {
      const next: Record<string, string> = {};
      for (const i of r.error.issues) { const p = String(i.path[0]); if (!next[p]) next[p] = i.message; }
      setPwErr(next);
      return;
    }
    try {
      await a.changePassword.mutateAsync(pw);
      setPw({ current: '', next: '', confirm: '' }); setPwErr({});
      toast.success(t('account.passwordChanged'));
    } catch (x) {
      const k = apiErrorKey(x);
      setPwErr(k === 'wrongPassword' ? { current: k } : {});
      toastError(x);
    }
  };

  const toggleIdentity = async (provider: 'google' | 'apple', connected: boolean) => {
    setBusyProvider(provider);
    try {
      await a.identity.mutateAsync({ provider, connected });
      toast.success(t(connected ? 'account.connected' : 'account.disconnected', { provider: provider === 'google' ? 'Google' : 'Apple' }));
    } catch (x) { toastError(x); } finally { setBusyProvider(null); }
  };

  const deleteAccount = async () => {
    try {
      await a.deleteAccount.mutateAsync(me.profile.username);
      setDeleteOpen(false);
      toast.success(t('account.deleted'));
      qc.clear();
      router.replace('/');
      router.refresh();
    } catch (x) { toastError(x); }
  };

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader title={t('nav.account')} description={t('account.subtitle')} />

      <SettingsCard title={t('account.email')} description={t('account.emailHint')} testId="account-email">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="t-body font-medium text-text" dir="ltr" data-testid="current-email">{me.user.email}</span>
          {me.user.emailVerified ? <Badge variant="success">{t('account.verified')}</Badge> : <Badge variant="warning">{t('account.unverified')}</Badge>}
        </div>
        {settings.pendingEmail ? (
          <div className="flex flex-col gap-3 rounded-md border border-line bg-surface-2 p-4" data-testid="email-pending">
            <div className="flex items-start gap-3">
              <MailCheck className="mt-0.5 size-5 shrink-0 text-success" />
              <div className="min-w-0">
                <p className="t-label text-text">{t('account.checkInbox')}</p>
                <p className="t-body text-text-muted">{t.rich('account.pendingBody', { email: settings.pendingEmail, b: (c) => <span dir="ltr" className="font-medium text-text">{c}</span> })}</p>
                {settings.emailSentAt ? <p className="mt-1 t-caption text-text-muted">{t('account.sentAgo', { when: fmtRelative(settings.emailSentAt, locale) })}</p> : null}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {demoMode ? <Button size="sm" onClick={async () => { try { await a.confirmEmail.mutateAsync(); toast.success(t('account.emailUpdated')); } catch (x) { toastError(x); } }} disabled={a.confirmEmail.isPending} data-testid="email-confirm-demo">{t('account.simulateVerify')}</Button> : null}
              <Button size="sm" variant="ghost" onClick={resend} disabled={a.requestEmail.isPending}>{t('account.resend')}</Button>
              <Button size="sm" variant="ghost" onClick={async () => { try { await a.cancelEmail.mutateAsync(); toast(t('account.emailCanceled')); } catch (x) { toastError(x); } }}>{t('account.cancelChange')}</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={sendEmail} className="flex flex-col gap-2 sm:flex-row sm:items-start" noValidate>
            <Field label={t('account.newEmail')} htmlFor="acc-email" error={err(emailErr)} className="flex-1">
              <Input id="acc-email" type="email" dir="ltr" className="text-start" value={email} onChange={(e) => { setEmail(e.target.value); setEmailErr(undefined); }} placeholder="name@example.com" autoComplete="email" aria-invalid={!!emailErr} data-testid="new-email" />
            </Field>
            <Button type="submit" className="sm:mt-[26px]" disabled={!email || a.requestEmail.isPending} data-testid="send-verification">
              {a.requestEmail.isPending ? <Loader2 className="animate-spin" /> : null}{t('account.sendLink')}
            </Button>
          </form>
        )}
      </SettingsCard>

      <SettingsCard
        title={t('account.password')}
        description={settings.passwordChangedAt ? t('account.passwordChangedAt', { date: fmtDate(settings.passwordChangedAt, locale) }) : t('account.passwordHint')}
        testId="account-password"
      >
        <form onSubmit={changePassword} className="grid gap-4 md:grid-cols-2" noValidate>
          <Field label={t('account.currentPassword')} htmlFor="pw-current" error={err(pwErr.current)} className="md:col-span-2 md:max-w-[calc(50%-0.5rem)]">
            <PasswordInput id="pw-current" value={pw.current} onChange={(v) => setPw((p) => ({ ...p, current: v }))} invalid={!!pwErr.current} autoComplete="current-password" testId="pw-current" />
          </Field>
          <Field label={t('account.newPassword')} htmlFor="pw-next" error={err(pwErr.next)}>
            <PasswordInput id="pw-next" value={pw.next} onChange={(v) => setPw((p) => ({ ...p, next: v }))} invalid={!!pwErr.next} autoComplete="new-password" testId="pw-next" />
            <StrengthMeter value={pw.next} />
          </Field>
          <Field label={t('account.confirmPassword')} htmlFor="pw-confirm" error={err(pwErr.confirm)}>
            <PasswordInput id="pw-confirm" value={pw.confirm} onChange={(v) => setPw((p) => ({ ...p, confirm: v }))} invalid={!!pwErr.confirm} autoComplete="new-password" testId="pw-confirm" />
          </Field>
          <div className="md:col-span-2">
            <Button type="submit" disabled={a.changePassword.isPending || !pw.next} data-testid="pw-submit">
              {a.changePassword.isPending ? <Loader2 className="animate-spin" /> : null}{t('account.updatePassword')}
            </Button>
          </div>
        </form>
      </SettingsCard>

      <SettingsCard title={t('account.linked')} description={t('account.linkedHint')} testId="account-linked">
        {/* Apple sign-in is not switched on yet (auth.apple): its row shows only if this account already has it */}
        {(['google', 'apple'] as const).filter((p) => demoMode || p === 'google' || me.user.identities.includes(p)).map((p) => {
          const on = me.user.identities.includes(p);
          const Icon = p === 'google' ? GoogleIcon : AppleIcon;
          return (
            <SettingRow key={p} label={<span className="inline-flex items-center gap-2"><Icon className="size-4" />{p === 'google' ? 'Google' : 'Apple'}</span>} description={on ? t('account.linkedOn', { email: me.user.email }) : t('account.linkedOff')}>
              {demoMode ? (
                <Button size="sm" variant={on ? 'ghost' : 'secondary'} onClick={() => toggleIdentity(p, !on)} disabled={busyProvider === p} data-testid={`identity-${p}`}>
                  {busyProvider === p ? <Loader2 className="animate-spin" /> : null}{on ? t('account.disconnect') : t('account.connect')}
                </Button>
              ) : null}
            </SettingRow>
          );
        })}
      </SettingsCard>

      <SettingsCard title={<span className="inline-flex items-center gap-2 text-danger"><ShieldAlert className="size-4" />{t('account.dangerZone')}</span>} className="border-[color-mix(in_oklab,var(--danger)_35%,var(--line))]">
        <SettingRow label={t('account.deleteTitle')} description={t('account.deleteHint')} stack>
          <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)} data-testid="delete-account">{t('account.deleteButton')}</Button>
        </SettingRow>
      </SettingsCard>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t('account.deleteConfirmTitle')}
        description={t('account.deleteConfirmBody', { username: me.profile.username })}
        typeToConfirm={me.profile.username}
        confirmLabel={t('account.deleteButton')}
        cancelLabel={t('cancel')}
        danger
        pending={a.deleteAccount.isPending}
        onConfirm={deleteAccount}
      />
      {guard}
    </div>
  );
}
