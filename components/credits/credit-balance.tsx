'use client';
import * as React from 'react';
import { motion, useAnimationControls } from 'motion/react';
import { useTranslations } from 'next-intl';
import { Spark } from '@/components/ui/spark';
import { NumberRoll } from '@/components/ui/number-roll';
import { useMe } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import { cn } from '@/lib/utils';

/** Header balance pill: number roll + spark flash on change (signature #3). Click → Top-up. */
export function CreditBalance({ className, compact }: { className?: string; compact?: boolean }) {
  const t = useTranslations('credits');
  const { data: me } = useMe();
  const open = useUi((s) => s.openModal);
  const controls = useAnimationControls();
  const prev = React.useRef<number | undefined>(undefined);
  const balance = me?.wallet.balance;
  React.useEffect(() => {
    if (balance === undefined) return;
    if (prev.current !== undefined && prev.current !== balance) {
      controls.start({ scale: [1, 1.5, 1], rotate: [0, 90, 90], opacity: [1, 0.6, 1], transition: { duration: 0.6, ease: [0.2, 0.8, 0.2, 1] } });
    }
    prev.current = balance;
  }, [balance, controls]);
  if (!me) return null;
  return (
    <button
      type="button"
      onClick={() => open('topup')}
      className={cn('inline-flex h-9 items-center gap-1.5 rounded-md bg-surface-2 px-2.5 text-text hover:bg-surface-3', className)}
      aria-label={t('balanceAria', { n: me.wallet.balance })}
    >
      <motion.span animate={controls} className="inline-grid text-ember-ink"><Spark className="size-3.5" /></motion.span>
      <NumberRoll value={me.wallet.balance} className="t-credits" />
      {!compact && <span className="t-caption text-text-muted max-sm:hidden">{t('left')}</span>}
    </button>
  );
}
