'use client';
import { pathPrefix } from '@/i18n/routing';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Loader2, Mail } from 'lucide-react';
import { api, ApiClientError } from '@/lib/api/client';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';

const COOLDOWN = 60;

/**
 * "Check your inbox". Demo: a button stands in for clicking the link.
 * Real mode: the link in the email confirms the account and signs the user in; this page only resends.
 */
export function VerifyEmail({ email, signedIn, real = false }: { email?: string; signedIn: boolean; real?: boolean }) {
  const t = useTranslations('auth.verify');
  const tc = useTranslations('auth.common');
  const locale = useLocale();
  const [left, setLeft] = React.useState(0);
  const [busy, setBusy] = React.useState<null | 'resend' | 'confirm'>(null);

  React.useEffect(() => {
    if (left <= 0) return;
    const id = window.setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [left]);

  const resend = async () => {
    setBusy('resend');
    try {
      await api('/api/auth/verify', { body: { action: 'resend', email, locale } });
      toast.success(t('resent'));
      setLeft(COOLDOWN);
    } catch (e) {
      if (e instanceof ApiClientError && e.code === 'cooldown') {
        toast.message(t('cooldown'));
        const m = /(\d+)s/.exec(e.message);
        setLeft(m ? Number(m[1]) : COOLDOWN);
      } else toast.error(tc('error'));
    } finally {
      setBusy(null);
    }
  };

  const confirm = async () => {
    setBusy('confirm');
    try {
      await api('/api/auth/verify', { body: { action: 'confirm' } });
      toast.success(t('verifiedToast'));
      window.location.assign(`${pathPrefix(locale)}/app`);
    } catch {
      toast.error(tc('error'));
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-6" data-testid="verify-email">
      <span className="grid size-14 place-items-center rounded-lg bg-surface-2"><Mail className="size-7 text-text" aria-hidden /></span>
      <header className="flex flex-col gap-2">
        <h1 className="t-display-m">{t('title')}</h1>
        <p className="t-body text-text-muted">
          {email ? t.rich('body', { email, b: (c) => <strong className="font-semibold text-text" dir="ltr">{c}</strong> }) : t('bodyNoEmail')}
        </p>
      </header>
      <div className="flex flex-col gap-2">
        {real ? (
          <Button asChild variant="primary" size="lg" className="w-full"><Link href="/login" data-testid="verify-login">{t('haveConfirmed')}</Link></Button>
        ) : signedIn ? (
          <Button variant="primary" size="lg" className="w-full" onClick={confirm} disabled={!!busy} data-testid="verify-confirm">
            {busy === 'confirm' ? <Loader2 className="animate-spin" /> : null}{t('verified')}
          </Button>
        ) : (
          <Button asChild variant="primary" size="lg" className="w-full"><Link href={{ pathname: '/login', query: { next: `${pathPrefix(locale)}/verify-email` } }}>{t('needLogin')}</Link></Button>
        )}
        <Button variant="secondary" size="lg" className="w-full" onClick={resend} disabled={!!busy || left > 0 || (real && !email)} aria-live="polite" data-testid="verify-resend">
          {busy === 'resend' ? <Loader2 className="animate-spin" /> : null}
          {left > 0 ? t('resendIn', { s: left }) : t('resend')}
        </Button>
      </div>
      <p className="rounded-md bg-surface-1 p-3 t-caption text-text-muted">{t('tips')}</p>
      <Link href="/signup" className="text-center t-label text-text-muted hover:text-text">{t('changeEmail')}</Link>
    </div>
  );
}
