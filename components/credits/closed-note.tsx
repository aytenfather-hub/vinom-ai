'use client';
import { useTranslations } from 'next-intl';
import { plans } from '@/config/plans';
import { TRIAL_CREDITS } from '@/config/plans';
import { cn } from '@/lib/utils';

const FREE_DAILY = TRIAL_CREDITS; // the one-time free trial (config/plans)

/** While payments are off (`payments.live`): no buy buttons anywhere, just this line where they would be. */
export function PaymentsClosedNote({ className }: { className?: string }) {
  const t = useTranslations('credits');
  return <p className={cn('t-caption text-text-muted', className)} data-testid="payments-closed">{t('closedNote', { n: FREE_DAILY })}</p>;
}
