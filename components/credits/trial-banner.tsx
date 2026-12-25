'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { X } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Spark } from '@/components/ui/spark';
import { useMe } from '@/lib/api/hooks';
import { TRIAL_NOTICE_DAYS } from '@/config/plans';
import { fmtDate, fmtNumber } from '@/lib/utils';

const DAY = 864e5;
const key = (exp: string) => `vinom:trial-banner:${exp}`;

/** The running free trial from /api/me, or null: what is left (never more than the balance) and when it ends. */
export function useTrial() {
  const { data: me } = useMe();
  const exp = me?.wallet.trialExpiresAt;
  const left = me?.wallet.trialBalance ?? 0;
  if (!exp || left <= 0) return null;
  return { left, expiresAt: exp };
}

/** "3 days left" banner on every app page during the last TRIAL_NOTICE_DAYS of the trial. × hides it for this trial. */
export function TrialBanner() {
  const t = useTranslations('credits');
  const locale = useLocale();
  const trial = useTrial();
  // hidden until mounted: the time left and the "closed" choice are only known in the browser
  const [state, setState] = React.useState<'unknown' | 'show' | 'hidden'>('unknown');
  React.useEffect(() => {
    if (!trial) return setState('hidden');
    const ms = Date.parse(trial.expiresAt) - Date.now();
    let closed = false;
    try {
      closed = localStorage.getItem(key(trial.expiresAt)) === '1';
    } catch {}
    setState(ms > 0 && ms <= TRIAL_NOTICE_DAYS * DAY && !closed ? 'show' : 'hidden');
  }, [trial?.expiresAt]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!trial || state !== 'show') return null;
  const days = Math.max(1, Math.ceil((Date.parse(trial.expiresAt) - Date.now()) / DAY));
  const close = () => {
    try {
      localStorage.setItem(key(trial.expiresAt), '1');
    } catch {}
    setState('hidden');
  };
  return (
    <div role="status" className="flex items-center justify-center gap-2 border-b border-line bg-surface-2 ps-3 text-text" data-testid="trial-banner">
      <Spark className="size-3.5 shrink-0 text-ember-ink" aria-hidden />
      <p className="min-w-0 py-2 t-label">
        {t('trial.banner', { days, n: fmtNumber(trial.left, locale) })}
        <span className="text-text-muted"> · {t('trial.ends', { date: fmtDate(trial.expiresAt, locale, { day: 'numeric', month: 'long' }) })}</span>
      </p>
      <Link href="/pricing" className="shrink-0 t-label text-ember-ink underline underline-offset-4 hover:no-underline" data-testid="trial-banner-plans">
        {t('trial.plans')}
      </Link>
      <button type="button" onClick={close} className="grid size-11 shrink-0 place-items-center rounded-md text-text-muted hover:text-text" aria-label={t('trial.dismiss')} data-testid="trial-banner-close">
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
