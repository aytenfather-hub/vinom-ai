'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowRight, FlaskConical, Loader2 } from 'lucide-react';
import { api, ApiClientError } from '@/lib/api/client';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DemoModeContext } from '@/components/providers/providers';
import { FormField, PasswordInput } from './form-field';
import { OAuthButtons, OrDivider } from './oauth-buttons';
import { MfaChallenge } from './mfa-challenge';
import { fieldErrors, loginSchema, safeNext } from './schemas';

const DEMO = [
  { as: 'free', email: 'free.demo@vinomai.com' },
  { as: 'pro', email: 'pro.demo@vinomai.com' },
  { as: 'admin', email: 'admin.demo@vinomai.com' },
] as const;

/** Server error code → message key (anything else: the generic login error). */
const LOGIN_ERRORS: Record<string, string> = {
  email_not_confirmed: 'login.unconfirmed',
  rate_limited: 'login.rateLimited',
  account_disabled: 'login.disabled',
  not_configured: 'login.notConfigured',
  unavailable: 'login.notConfigured',
};

/** `mfa`: already signed in with a password or Google, but two-factor is on and no code was entered yet. */
export function LoginForm({ mfa = false }: { mfa?: boolean } = {}) {
  const t = useTranslations('auth');
  const tv = useTranslations('auth.validation');
  const locale = useLocale();
  const demoMode = React.useContext(DemoModeContext);
  const sp = useSearchParams();
  const next = sp.get('next');
  const [values, setValues] = React.useState({ email: '', password: '' });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(sp.get('error') === 'link_invalid' ? t('login.linkInvalid') : null);
  const [unconfirmed, setUnconfirmed] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [needCode, setNeedCode] = React.useState(mfa);

  const done = () => window.location.assign(safeNext(next, locale));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setUnconfirmed(null);
    const parsed = loginSchema(tv).safeParse(values);
    if (!parsed.success) {
      const errs = fieldErrors(parsed.error);
      setErrors(errs);
      document.getElementById(errs.email ? 'login-email' : 'login-password')?.focus();
      return;
    }
    setErrors({});
    setBusy('form');
    try {
      const res = await api<{ ok: boolean; mfaRequired?: boolean }>('/api/auth/login', { body: parsed.data });
      if (res.mfaRequired) {
        setNeedCode(true);
        setBusy(null);
        return;
      }
      toast.success(t('login.success'));
      done();
    } catch (err) {
      const code = err instanceof ApiClientError ? err.code : '';
      if (code === 'email_not_confirmed') setUnconfirmed(parsed.data.email);
      setFormError(t(LOGIN_ERRORS[code] ?? 'login.error'));
      setBusy(null);
    }
  };

  const demo = async (as: (typeof DEMO)[number]['as']) => {
    setBusy(as);
    try {
      await api('/api/auth/demo', { body: { as } });
      toast.success(t('login.success'));
      done();
    } catch {
      setFormError(t('login.error'));
      setBusy(null);
    }
  };

  if (needCode) return <MfaChallenge onDone={() => { toast.success(t('login.success')); done(); }} />;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="t-display-m">{t('login.title')}</h1>
        <p className="t-body text-text-muted">{next ? t('login.nextHint') : t('login.subtitle')}</p>
      </header>

      <OAuthButtons next={next} disabled={!!busy} />
      <OrDivider />

      <form onSubmit={submit} noValidate className="flex flex-col gap-4" aria-describedby={formError ? 'login-form-error' : undefined}>
        <FormField id="login-email" label={t('fields.email')} error={errors.email}>
          {(aria) => <Input {...aria} type="email" autoComplete="email" inputMode="email" placeholder={t('fields.emailPlaceholder')} value={values.email} onChange={(e) => setValues((v) => ({ ...v, email: e.target.value }))} />}
        </FormField>
        <FormField
          id="login-password"
          label={t('fields.password')}
          error={errors.password}
          labelAside={<Link href="/forgot-password" className="t-caption text-text-muted underline-offset-4 hover:text-text hover:underline">{t('login.forgot')}</Link>}
        >
          {(aria) => <PasswordInput {...aria} autoComplete="current-password" value={values.password} onChange={(e) => setValues((v) => ({ ...v, password: e.target.value }))} />}
        </FormField>
        {formError ? (
          <div id="login-form-error" role="alert" className="flex flex-col gap-1 rounded-md border border-line bg-surface-2 px-3 py-2 t-caption text-danger">
            <p>{formError}</p>
            {unconfirmed ? (
              <Link href={{ pathname: '/verify-email', query: { email: unconfirmed } }} className="font-semibold text-text underline underline-offset-4" data-testid="login-resend-confirm">{t('login.resendLink')}</Link>
            ) : null}
          </div>
        ) : null}
        <Button type="submit" variant="primary" size="lg" className="mt-1 w-full" disabled={!!busy} data-testid="login-submit">
          {busy === 'form' ? <><Loader2 className="animate-spin" />{t('login.submitting')}</> : t('login.submit')}
        </Button>
      </form>

      {demoMode ? (
        <section className="rounded-md border border-dashed border-line bg-surface-1 p-4" aria-labelledby="demo-accounts-title" data-testid="demo-accounts">
          <h2 id="demo-accounts-title" className="flex items-center gap-2 t-label text-text"><FlaskConical className="size-4 text-text-muted" />{t('demo.title')}</h2>
          <p className="mt-1 t-caption text-text-muted">{t('demo.body')}</p>
          <div className="mt-3 grid gap-1.5">
            {DEMO.map((d) => (
              <button
                key={d.as}
                type="button"
                onClick={() => demo(d.as)}
                disabled={!!busy}
                data-testid={`login-demo-${d.as}`}
                className="group flex min-h-11 items-center justify-between gap-2 rounded-sm border border-line bg-surface-2 px-3 py-2 text-start transition-colors hover:bg-surface-3 disabled:opacity-50"
              >
                <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
                  <span className="t-label text-text">{t(`demo.${d.as}`)}</span>
                  <span className="truncate t-caption text-text-muted" dir="ltr">{d.email}</span>
                </span>
                {busy === d.as ? <Loader2 className="size-4 shrink-0 animate-spin" /> : <ArrowRight className="size-4 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <p className="text-center t-body text-text-muted">
        {t('login.noAccount')}{' '}
        <Link href={next ? { pathname: '/signup', query: { next } } : '/signup'} className="font-semibold text-text underline-offset-4 hover:underline">{t('login.signupLink')}</Link>
      </p>
    </div>
  );
}
