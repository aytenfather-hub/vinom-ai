'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { api } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { AppleIcon, GoogleIcon } from '@/components/ui/icon';
import { safeNext } from './schemas';

/** Mock "Continue with Google / Apple" — signs in as the Pro demo user, then follows ?next=. */
export function OAuthButtons({ next, disabled }: { next?: string | null; disabled?: boolean }) {
  const t = useTranslations('auth.oauth');
  const locale = useLocale();
  const [busy, setBusy] = React.useState<null | 'google' | 'apple'>(null);
  const go = async (provider: 'google' | 'apple') => {
    setBusy(provider);
    try {
      await api('/api/auth/oauth', { body: { provider } });
      toast.success(t('demoToast', { provider: provider === 'google' ? 'Google' : 'Apple' }));
      window.location.assign(safeNext(next, locale));
    } catch {
      toast.error(t('error'));
      setBusy(null);
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <Button variant="outline" size="lg" className="w-full" onClick={() => go('google')} disabled={disabled || !!busy} data-testid="oauth-google">
        {busy === 'google' ? <Loader2 className="animate-spin" /> : <GoogleIcon />}
        {busy === 'google' ? t('connecting') : t('google')}
      </Button>
      <Button variant="outline" size="lg" className="w-full" onClick={() => go('apple')} disabled={disabled || !!busy} data-testid="oauth-apple">
        {busy === 'apple' ? <Loader2 className="animate-spin" /> : <AppleIcon />}
        {busy === 'apple' ? t('connecting') : t('apple')}
      </Button>
    </div>
  );
}

export function OrDivider() {
  const t = useTranslations('auth.oauth');
  return (
    <div className="flex items-center gap-3 t-caption text-text-muted" role="separator">
      <span className="h-px flex-1 bg-line" />
      {t('or')}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}
