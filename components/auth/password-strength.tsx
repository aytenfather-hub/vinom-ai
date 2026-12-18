'use client';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { passwordScore } from './schemas';

const TONE = ['bg-surface-3', 'bg-danger', 'bg-warning', 'bg-success', 'bg-success'] as const;
const TEXT = ['text-text-muted', 'text-danger', 'text-warning', 'text-success', 'text-success'] as const;

/** 4-segment strength meter, announced politely to screen readers. */
export function PasswordStrength({ value, id }: { value: string; id?: string }) {
  const t = useTranslations('auth.strength');
  const score = passwordScore(value);
  return (
    <div id={id} className="flex flex-col gap-1.5" data-testid="password-strength">
      <div className="flex gap-1" aria-hidden>
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cn('h-1 flex-1 rounded-full transition-colors duration-200', value && score >= i ? TONE[score] : 'bg-surface-3')} />
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 t-caption">
        <span className="text-text-muted">{t('hint')}</span>
        {value ? <span className={cn('shrink-0 font-semibold', TEXT[score])} aria-live="polite">{t('label')}: {t(`s${score}`)}</span> : null}
      </div>
    </div>
  );
}
