'use client';
import { pathPrefix } from '@/i18n/routing';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Loader2, ShieldCheck } from 'lucide-react';
import { api, ApiClientError } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from './form-field';

import { clearPrivateCaches } from '@/lib/sign-out';
const ERRORS: Record<string, string> = {
  invalid_code: 'mfa.wrongCode',
  rate_limited: 'login.rateLimited',
  account_disabled: 'login.disabled',
  unauthorized: 'mfa.expired',
  not_configured: 'login.notConfigured',
};

/**
 * Second sign-in step for accounts with two-factor on: a 6-digit code from the authenticator app,
 * or one of the one-time recovery codes (which turns two-factor off so the user can set it up again).
 */
export function MfaChallenge({ onDone, compact }: { onDone: () => void; compact?: boolean }) {
  const t = useTranslations('auth');
  const locale = useLocale();
  const [useRecovery, setUseRecovery] = React.useState(false);
  const [value, setValue] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!useRecovery && !/^\d{6}$/.test(value)) { setError(t('mfa.code6')); return; }
    if (useRecovery && value.trim().length < 10) { setError(t('mfa.wrongCode')); return; }
    setBusy(true);
    try {
      const res = await api<{ ok: boolean; twoFactorDisabled?: boolean; signInAgain?: boolean }>('/api/auth/mfa', { body: useRecovery ? { recoveryCode: value } : { code: value } });
      if (res.signInAgain) {
        toast.success(t('mfa.recoveredSignIn'));
        window.location.assign(`${pathPrefix(locale)}/login`);
        return;
      }
      if (res.twoFactorDisabled) toast.success(t('mfa.recovered'));
      onDone();
    } catch (err) {
      const code = err instanceof ApiClientError ? err.code : '';
      setError(t(ERRORS[code] ?? 'login.error'));
      setBusy(false);
    }
  };

  const signOut = async () => {
    try { await api('/api/auth/logout', { body: { scope: 'local' } }); } catch { /* signed out anyway */ }
    await clearPrivateCaches();
    window.location.assign(`${pathPrefix(locale)}/login`);
  };

  return (
    <div className="flex flex-col gap-6" data-testid="mfa-challenge">
      <header className="flex flex-col gap-2">
        {!compact ? <span className="grid size-11 place-items-center rounded-md bg-surface-2 text-text"><ShieldCheck className="size-5" /></span> : null}
        <h1 className="t-display-m">{t('mfa.title')}</h1>
        <p className="t-body text-text-muted">{useRecovery ? t('mfa.recoveryBody') : t('mfa.body')}</p>
      </header>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormField id="mfa-code" label={useRecovery ? t('mfa.recoveryLabel') : t('mfa.codeLabel')} error={error ?? undefined}>
          {(aria) => (
            <Input
              {...aria}
              dir="ltr"
              autoFocus
              inputMode={useRecovery ? 'text' : 'numeric'}
              autoComplete="one-time-code"
              maxLength={useRecovery ? 20 : 6}
              value={value}
              onChange={(e) => { setValue(useRecovery ? e.target.value : e.target.value.replace(/\D/g, '').slice(0, 6)); setError(null); }}
              placeholder={useRecovery ? 'xxxxx-xxxxx' : '000000'}
              className="h-12 text-center font-mono text-[20px] tracking-[0.3em]"
              data-testid="mfa-input"
            />
          )}
        </FormField>
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy} data-testid="mfa-submit">
          {busy ? <Loader2 className="animate-spin" /> : null}{t('mfa.submit')}
        </Button>
      </form>
      <div className="flex flex-col items-center gap-2 t-caption">
        <button type="button" className="text-text underline underline-offset-4" onClick={() => { setUseRecovery((v) => !v); setValue(''); setError(null); }} data-testid="mfa-toggle">
          {useRecovery ? t('mfa.useApp') : t('mfa.useRecovery')}
        </button>
        <button type="button" className="text-text-muted underline-offset-4 hover:underline" onClick={signOut}>{t('mfa.otherAccount')}</button>
      </div>
    </div>
  );
}
