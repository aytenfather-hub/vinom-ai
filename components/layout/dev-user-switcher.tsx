'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { FlaskConical, RotateCcw } from 'lucide-react';
import { api } from '@/lib/api/client';
import { useMe } from '@/lib/api/hooks';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/menu';
import { cn } from '@/lib/utils';

/** Demo-only: switch between Free / Pro / Admin demo users and reset demo data. Fixed bottom corner. */
export function DevUserSwitcher() {
  const t = useTranslations('dev');
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [busy, setBusy] = React.useState(false);
  const switchTo = async (as: 'free' | 'pro' | 'admin') => {
    setBusy(true);
    await api('/api/auth/demo', { body: { as } });
    await qc.invalidateQueries();
    setBusy(false);
    window.location.reload();
  };
  const reset = async () => {
    setBusy(true);
    await api('/api/dev/reset', { method: 'POST' });
    await qc.invalidateQueries();
    setBusy(false);
    window.location.reload();
  };
  const current = me?.user.id === 'u_free' ? 'free' : me?.user.id === 'u_pro' ? 'pro' : me?.user.id === 'u_admin' ? 'admin' : null;
  return (
    <Popover>
      <PopoverTrigger className="fixed bottom-3 start-3 z-40 inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface-3/95 px-3 max-md:w-8 max-md:justify-center max-md:px-0 text-[11px] font-semibold text-text-muted shadow-pop backdrop-blur hover:text-text max-lg:bottom-[calc(env(safe-area-inset-bottom)+72px)]" data-testid="dev-switcher">
        <FlaskConical className="size-3.5" />
        {/* phones: icon only, so it never covers the studio composer */}
        <span className="max-md:sr-only">{t('demo')}{current ? ` · ${t(`users.${current}`)}` : ''}</span>
      </PopoverTrigger>
      <PopoverContent side="top" className="w-64">
        <div className="mb-2 t-caption text-text-muted">{t('switchHint')}</div>
        <div className="flex flex-col gap-1">
          {(['free', 'pro', 'admin'] as const).map((u) => (
            <button key={u} type="button" disabled={busy} onClick={() => switchTo(u)} data-testid={`demo-${u}`} className={cn('flex h-9 items-center justify-between rounded-sm px-2.5 t-label hover:bg-surface-2', current === u && 'bg-surface-2')}>
              {t(`users.${u}`)}
              <span className="t-caption text-text-muted">{t(`usersHint.${u}`)}</span>
            </button>
          ))}
        </div>
        <button type="button" disabled={busy} onClick={reset} className="mt-2 flex h-9 w-full items-center gap-2 rounded-sm px-2.5 t-label text-text-muted hover:bg-surface-2 hover:text-text">
          <RotateCcw className="size-3.5" />{t('reset')}
        </button>
      </PopoverContent>
    </Popover>
  );
}
