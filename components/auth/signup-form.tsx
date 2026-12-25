'use client';
import { pathPrefix } from '@/i18n/routing';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { api, ApiClientError } from '@/lib/api/client';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/controls';
import { Badge } from '@/components/ui/badge';
import { plans, TRIAL_CREDITS } from '@/config/plans';
import { l10n } from '@/lib/utils';
import { FormField, PasswordInput } from './form-field';
import { OAuthButtons, OrDivider } from './oauth-buttons';
import { PasswordStrength } from './password-strength';
import { fieldErrors, signupSchema } from './schemas';
import { currentAttribution } from '@/lib/attribution-client';
import { Turnstile, TURNSTILE_SITE_KEY, type TurnstileHandle } from './turnstile';
import { peekPending, type PendingPrompt } from '@/lib/pending-prompt';
import { Sparkles } from 'lucide-react';

export function SignupForm() {
  const t = useTranslations('auth');
  const tv = useTranslations('auth.validation');
  const locale = useLocale();
  const sp = useSearchParams();
  const planParam = sp.get('plan');
  const plan = plans.find((p) => p.id === planParam);
  const [values, setValues] = React.useState({ name: '', email: '', password: '', terms: false });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<React.ReactNode>(null);
  const [busy, setBusy] = React.useState(false);
  const [captcha, setCaptcha] = React.useState('');
  const captchaRef = React.useRef<TurnstileHandle>(null);
  const prefix = pathPrefix(locale);
  const onboardingUrl = `${prefix}/onboarding${plan ? `?plan=${plan.id}` : ''}`;
  // the idea typed on the home page before signing up (kept in this browser; the app brings them back to it)
  const next = sp.get('next');
  const [idea, setIdea] = React.useState<PendingPrompt | null>(null);
  React.useEffect(() => { setIdea(peekPending()); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = signupSchema(tv).safeParse(values);
    if (!parsed.success) {
      const errs = fieldErrors(parsed.error);
      setErrors(errs);
      const first = ['name', 'email', 'password', 'terms'].find((k) => errs[k]);
      document.getElementById(`signup-${first}`)?.focus();
      return;
    }
    setErrors({});
    if (TURNSTILE_SITE_KEY && !captcha) {
      setFormError(t('signup.captchaNeeded'));
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ needsConfirmation?: boolean }>('/api/auth/signup', { body: { name: parsed.data.name, email: parsed.data.email, password: parsed.data.password, locale, terms: true, src: currentAttribution(), captcha: captcha || undefined } });
      if (res.needsConfirmation) {
        window.location.assign(`${prefix}/verify-email?email=${encodeURIComponent(parsed.data.email)}`);
        return;
      }
      toast.success(t('signup.success'));
      window.location.assign(onboardingUrl);
    } catch (err) {
      const code = err instanceof ApiClientError ? err.code : '';
      if (code === 'email_taken') {
        setErrors({ email: t('signup.emailTaken') });
        document.getElementById('signup-email')?.focus();
      } else if (code === 'disposable_email') {
        setErrors({ email: t('signup.disposableEmail') });
        document.getElementById('signup-email')?.focus();
      } else if (code === 'weak_password') {
        setErrors({ password: t('signup.weakPassword') });
        document.getElementById('signup-password')?.focus();
      } else if (code === 'not_configured' || code === 'unavailable') setFormError(t('login.notConfigured'));
      else if (code === 'captcha_failed') setFormError(t('signup.captchaFailed'));
      else setFormError(t(code === 'signup_limit' ? 'signup.signupLimit' : code === 'rate_limited' ? 'signup.rateLimited' : 'signup.error'));
      captchaRef.current?.reset(); // a token works once
      setBusy(false);
    }
  };

  const set = <K extends keyof typeof values>(k: K, v: (typeof values)[K]) => setValues((s) => ({ ...s, [k]: v }));

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="t-display-m">{t('signup.title')}</h1>
        <p className="t-body text-text-muted">{t('signup.subtitle', { n: TRIAL_CREDITS })}</p>
        {plan && plan.id !== 'free' ? (
          <p className="flex flex-wrap items-center gap-2 rounded-md bg-surface-2 px-3 py-2 t-caption text-text-muted" data-testid="signup-plan">
            <Badge variant="pro">{l10n(plan.name, locale)}</Badge>
            {t('signup.planNote', { plan: l10n(plan.name, locale) })}
          </p>
        ) : null}
        {idea ? (
          <div className="flex gap-2.5 rounded-md border border-line bg-surface-2 px-3 py-2.5" data-testid="signup-idea" role="status">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-ultra" aria-hidden />
            <div className="min-w-0">
              <p className="t-label text-text">{t('signup.ideaSaved')}</p>
              <p className="mt-0.5 line-clamp-2 t-caption text-text-muted"><bdi>{locale === 'ar' ? `«${idea.prompt}»` : `“${idea.prompt}”`}</bdi></p>
            </div>
          </div>
        ) : null}
      </header>

      <OAuthButtons next={onboardingUrl} disabled={busy} />
      <p className="-mt-2 text-center t-caption text-text-muted" data-testid="signup-consent-line">
        {t.rich('signup.byContinuing', {
          terms: (c) => <Link href="/legal/terms" target="_blank" className="font-semibold text-text underline underline-offset-4">{c}</Link>,
          privacy: (c) => <Link href="/legal/privacy" target="_blank" className="font-semibold text-text underline underline-offset-4">{c}</Link>,
        })}
      </p>
      <OrDivider />

      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormField id="signup-name" label={t('fields.name')} error={errors.name}>
          {(aria) => <Input {...aria} autoComplete="name" placeholder={t('fields.namePlaceholder')} value={values.name} onChange={(e) => set('name', e.target.value)} />}
        </FormField>
        <FormField id="signup-email" label={t('fields.email')} error={errors.email}>
          {(aria) => <Input {...aria} type="email" autoComplete="email" inputMode="email" placeholder={t('fields.emailPlaceholder')} value={values.email} onChange={(e) => set('email', e.target.value)} />}
        </FormField>
        <FormField id="signup-password" label={t('fields.password')} error={errors.password}>
          {(aria) => (
            <div className="flex flex-col gap-2">
              <PasswordInput {...aria} aria-describedby={[aria['aria-describedby'], 'signup-strength'].filter(Boolean).join(' ')} autoComplete="new-password" value={values.password} onChange={(e) => set('password', e.target.value)} />
              <PasswordStrength id="signup-strength" value={values.password} />
            </div>
          )}
        </FormField>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-start gap-3">
            <Checkbox
              id="signup-terms"
              checked={values.terms}
              onCheckedChange={(c) => set('terms', c === true)}
              aria-invalid={errors.terms ? true : undefined}
              aria-describedby={errors.terms ? 'signup-terms-error' : undefined}
              className="mt-0.5"
              data-testid="signup-terms"
            />
            <label htmlFor="signup-terms" className="t-body text-text-muted">
              {t.rich('signup.terms', {
                terms: (c) => <Link href="/legal/terms" target="_blank" className="font-semibold text-text underline underline-offset-4">{c}</Link>,
                privacy: (c) => <Link href="/legal/privacy" target="_blank" className="font-semibold text-text underline underline-offset-4">{c}</Link>,
              })}
            </label>
          </div>
          <p id="signup-terms-error" role="alert" aria-live="polite" className={errors.terms ? 't-caption text-danger' : 'sr-only'}>{errors.terms ?? ''}</p>
        </div>
        <Turnstile ref={captchaRef} onToken={setCaptcha} locale={locale} />
        {formError ? <p role="alert" className="rounded-md border border-line bg-surface-2 px-3 py-2 t-caption text-danger">{formError}</p> : null}
        <Button type="submit" variant="primary" size="lg" className="mt-1 w-full" disabled={busy} data-testid="signup-submit">
          {busy ? <><Loader2 className="animate-spin" />{t('signup.submitting')}</> : t('signup.submit')}
        </Button>
      </form>

      <p className="text-center t-body text-text-muted">
        {t('signup.haveAccount')}{' '}
        <Link href={next ? { pathname: '/login', query: { next } } : '/login'} className="font-semibold text-text underline-offset-4 hover:underline" data-testid="signup-login-link">{t('signup.loginLink')}</Link>
      </p>
    </div>
  );
}
