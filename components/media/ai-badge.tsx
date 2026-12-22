'use client';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

/**
 * Visible "AI" label on generated media (Terms 11.1, EU AI Act Art. 50 transparency). Sits over the top start corner.
 * `full` spells it out ("Made with AI" / «صُنع بالذكاء الاصطناعي»): used where a result is shown to the public.
 */
export function AiBadge({ className, full }: { className?: string; full?: boolean }) {
  const t = useTranslations('common.ai');
  if (full) {
    return (
      <span
        className={cn('pointer-events-none inline-flex h-7 items-center gap-1.5 rounded-sm bg-scrim px-2 text-[12px] font-semibold text-bone backdrop-blur-sm', className)}
        data-testid="ai-badge"
        data-full=""
      >
        <span className="font-mono text-[11px] tracking-wide" dir="ltr" aria-hidden>{t('badge')}</span>
        <span>{t('label')}</span>
      </span>
    );
  }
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
