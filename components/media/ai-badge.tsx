'use client';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

/** Visible "AI" label on generated media (Terms 11.1, EU AI Act Art. 50 transparency). Sits over the top start corner. */
export function AiBadge({ className }: { className?: string }) {
  const t = useTranslations('common.ai');
  return (
    <span
      className={cn('pointer-events-none inline-flex h-6 items-center rounded-sm bg-scrim px-1.5 font-mono text-[11px] font-semibold tracking-wide text-bone backdrop-blur-sm', className)}
      title={t('label')}
      aria-label={t('label')}
      role="img"
      data-testid="ai-badge"
      dir="ltr"
    >
      {t('badge')}
    </span>
  );
}
