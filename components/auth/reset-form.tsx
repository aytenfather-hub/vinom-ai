'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { motion } from 'motion/react';
import { CircleCheck, Loader2, TriangleAlert } from 'lucide-react';
import { api, ApiClientError } from '@/lib/api/client';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { fadeUp } from '@/lib/motion';
import { FormField, PasswordInput } from './form-field';
import { PasswordStrength } from './password-strength';
import { fieldErrors, resetSchema } from './schemas';
import { BackToLogin } from './forgot-form';
import { MfaChallenge } from './mfa-challenge';

/**
 * Demo: the reset token travels in ?token=.
 * Real mode (`session`): the emailed link already signed the user into a short recovery session on
 * the server, so there is no token here; `session.ok` says whether that session exists and
 * `session.mfa` that the account has two-factor on, so the code comes first.
 */
export function ResetForm({ session }: { session?: { ok: boolean; mfa?: boolean } }) {
  const t = useTranslations('auth');
  const tv = useTranslations('auth.validation');
  const sp = useSearchParams();
  const token = sp.get('token');
  const usable = session ? session.ok && sp.get('error') !== 'expired' : !!token;
  const [values, setValues] = React.useState({ password: '', confirm: '' });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [state, setState] = React.useState<'form' | 'busy' | 'done' | 'expired'>(usable ? 'form' : 'expired');
  const [formError, setFormError] = React.useState<string | null>(null);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const [needCode, setNeedCode] = React.useState(Boolean(usable && session?.mfa));

  React.useEffect(() => { if (state === 'done' || state === 'expired') headingRef.current?.focus(); }, [state]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = resetSchema(tv).safeParse(values);
    if (!parsed.success) {
      const errs = fieldErrors(parsed.error);
      setErrors(errs);
      document.getElementById(errs.password ? 'reset-password' : 'reset-confirm')?.focus();
      return;
    }
    setErrors({});
    setState('busy');
    try {
      await api('/api/auth/reset', { body: { token, password: parsed.data.password } });
      setState('done');
    } catch (err) {
      const code = err instanceof ApiClientError ? err.code : '';
      if (code === 'token_expired') setState('expired');
      else if (code === 'same_password' || code === 'weak_password') { setErrors({ password: t(code === 'same_password' ? 'reset.samePassword' : 'reset.weakPassword') }); setState('form'); }
      else { setFormError(t('common.error')); setState('form'); }
    }
  };

  if (state === 'done' || state === 'expired') {
    const done = state === 'done';
    return (
      <motion.div variants={fadeUp} initial="hidden" animate="show" className="flex flex-col gap-6" data-testid={done ? 'reset-done' : 'reset-expired'}>
        <span className="grid size-14 place-items-center rounded-lg bg-surface-2">
          {done ? <CircleCheck className="size-7 text-success" aria-hidden /> : <TriangleAlert className="size-7 text-warning" aria-hidden />}
        </span>
        <header className="flex flex-col gap-2">
          <h1 ref={headingRef} tabIndex={-1} className="t-display-m outline-none">{done ? t('reset.doneTitle') : t('reset.expiredTitle')}</h1>
          <p className="t-body text-text-muted">{done ? t('reset.doneBody') : token || session ? t('reset.expired') : t('reset.missingToken')}</p>
        </header>
        {done ? (
          <Button asChild variant="primary" size="lg" className="w-full"><Link href="/login">{t('reset.toLogin')}</Link></Button>
        ) : (
          <>
            <Button asChild variant="secondary" size="lg" className="w-full"><Link href="/forgot-password">{t('reset.requestNew')}</Link></Button>
            <BackToLogin />
          </>
        )}
      </motion.div>
    );
  }

  if (needCode) return <MfaChallenge compact onDone={() => setNeedCode(false)} />;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="t-display-m">{t('reset.title')}</h1>
        <p className="t-body text-text-muted">{t('reset.subtitle')}</p>
      </header>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormField id="reset-password" label={t('fields.newPassword')} error={errors.password}>
          {(aria) => (
            <div className="flex flex-col gap-2">
              <PasswordInput {...aria} autoComplete="new-password" value={values.password} onChange={(e) => setValues((v) => ({ ...v, password: e.target.value }))} />
              <PasswordStrength value={values.password} />
            </div>
          )}
        </FormField>
        <FormField id="reset-confirm" label={t('fields.confirmPassword')} error={errors.confirm}>
          {(aria) => <PasswordInput {...aria} autoComplete="new-password" value={values.confirm} onChange={(e) => setValues((v) => ({ ...v, confirm: e.target.value }))} />}
        </FormField>
        {formError ? <p role="alert" className="t-caption text-danger">{formError}</p> : null}
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={state === 'busy'} data-testid="reset-submit">
          {state === 'busy' ? <><Loader2 className="animate-spin" />{t('reset.submitting')}</> : t('reset.submit')}
        </Button>
      </form>
      <BackToLogin />
    </div>
  );
}
