'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import { ArrowLeft, Loader2, MailCheck } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DemoModeContext } from '@/components/providers/providers';
import { fadeUp } from '@/lib/motion';
import { FormField } from './form-field';
import { fieldErrors, forgotSchema } from './schemas';

export function ForgotForm() {
  const t = useTranslations('auth');
  const tv = useTranslations('auth.validation');
  const locale = useLocale();
  const demoMode = React.useContext(DemoModeContext);
  const [email, setEmail] = React.useState('');
  const [error, setError] = React.useState<string>();
  const [formError, setFormError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [sent, setSent] = React.useState<string | null>(null);
  const headingRef = React.useRef<HTMLHeadingElement>(null);

  React.useEffect(() => { if (sent) headingRef.current?.focus(); }, [sent]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = forgotSchema(tv).safeParse({ email });
    if (!parsed.success) {
      setError(fieldErrors(parsed.error).email);
      document.getElementById('forgot-email')?.focus();
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      await api('/api/auth/forgot', { body: { ...parsed.data, locale } });
      setSent(parsed.data.email);
    } catch {
      setFormError(t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <motion.div variants={fadeUp} initial="hidden" animate="show" className="flex flex-col gap-6" data-testid="forgot-sent">
        <span className="grid size-14 place-items-center rounded-lg bg-surface-2"><MailCheck className="size-7 text-success" aria-hidden /></span>
        <header className="flex flex-col gap-2">
          <h1 ref={headingRef} tabIndex={-1} className="t-display-m outline-none">{t('forgot.sentTitle')}</h1>
          <p className="t-body text-text-muted">{t.rich('forgot.sentBody', { email: sent, b: (c) => <strong className="font-semibold text-text" dir="ltr">{c}</strong> })}</p>
        </header>
        <div className="flex flex-col gap-2">
          {demoMode ? (
            <Button asChild variant="secondary" size="lg" className="w-full">
              <Link href={{ pathname: '/reset-password', query: { token: 'demo-reset-token' } }} data-testid="forgot-demo-link">{t('forgot.demoLink')}</Link>
            </Button>
          ) : null}
          <Button variant="ghost" size="lg" className="w-full" onClick={() => { setSent(null); setEmail(''); }}>{t('forgot.tryAgain')}</Button>
        </div>
        <BackToLogin />
      </motion.div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="t-display-m">{t('forgot.title')}</h1>
        <p className="t-body text-text-muted">{t('forgot.subtitle')}</p>
      </header>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormField id="forgot-email" label={t('fields.email')} error={error}>
          {(aria) => <Input {...aria} type="email" autoComplete="email" inputMode="email" placeholder={t('fields.emailPlaceholder')} value={email} onChange={(e) => setEmail(e.target.value)} />}
        </FormField>
        {formError ? <p role="alert" className="t-caption text-danger">{formError}</p> : null}
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy} data-testid="forgot-submit">
          {busy ? <><Loader2 className="animate-spin" />{t('forgot.submitting')}</> : t('forgot.submit')}
        </Button>
      </form>
      <BackToLogin />
    </div>
  );
}

export function BackToLogin() {
  const t = useTranslations('auth');
  return (
    <Link href="/login" className="inline-flex items-center justify-center gap-2 t-label text-text-muted hover:text-text">
      <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />{t('common.backToLogin')}
    </Link>
  );
}
