'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { api } from '@/lib/api/client';
import { DemoModeContext } from '@/components/providers/providers';
import { Button } from '@/components/ui/button';
import { AppleIcon, GoogleIcon } from '@/components/ui/icon';
import { safeNext } from './schemas';
import { currentAttribution } from '@/lib/attribution-client';

type Provider = 'google' | 'apple';

/**
 * "Continue with Google / Apple".
 * - Demo: signs in as the Pro demo user, then follows ?next=.
 * - Real mode: asks the server which providers are switched on. An enabled one sends the browser to
 *   the provider; it comes back through /api/auth/callback. A disabled one shows "Coming soon"
 *   (Apple stays locked until an admin turns on `auth.apple`).
 */
export function OAuthButtons({ next, disabled }: { next?: string | null; disabled?: boolean }) {
  const t = useTranslations('auth.oauth');
  const locale = useLocale();
  const demoMode = React.useContext(DemoModeContext);
  const [busy, setBusy] = React.useState<null | Provider>(null);
  const [enabled, setEnabled] = React.useState<Record<Provider, boolean> | null>(demoMode ? { google: true, apple: true } : null);

  React.useEffect(() => {
    if (demoMode) return;
    let alive = true;
    api<Record<Provider, boolean>>('/api/auth/oauth')
      .then((v) => alive && setEnabled(v))
      .catch(() => alive && setEnabled({ google: false, apple: false }));
    return () => { alive = false; };
  }, [demoMode]);

  const go = async (provider: Provider) => {
    setBusy(provider);
    try {
      const res = await api<{ url?: string }>('/api/auth/oauth', { body: { provider, next: safeNext(next, locale), src: currentAttribution() } });
      if (res.url) {
        window.location.assign(res.url);
        return;
      }
      toast.success(t('demoToast', { provider: provider === 'google' ? 'Google' : 'Apple' }));
      window.location.assign(safeNext(next, locale));
    } catch {
      toast.error(t('error'));
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-2" aria-busy={enabled === null || undefined}>
      {(['google', 'apple'] as const).map((p) => {
        const on = enabled?.[p] === true;
        const soon = enabled !== null && !on;
        return (
          <Button key={p} variant="outline" size="lg" className="w-full" onClick={() => go(p)} disabled={disabled || !!busy || !on} data-testid={`oauth-${p}`}>
            {busy === p ? <Loader2 className="animate-spin" /> : p === 'google' ? <GoogleIcon /> : <AppleIcon />}
            {busy === p ? t('connecting') : t(p)}
            {soon ? <span className="ms-auto rounded-full bg-surface-3 px-2 py-0.5 t-caption text-text-muted">{t('soon')}</span> : null}
          </Button>
        );
      })}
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
