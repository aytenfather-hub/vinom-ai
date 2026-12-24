import { useLocale, useTranslations } from 'next-intl';
import { Check, Lock, Minus } from 'lucide-react';
import { comparisonRows, planFeature, plans } from '@/config/plans';
import { Credits } from '@/components/ui/spark';
import { cn, fmtNumber, l10n } from '@/lib/utils';

/** Full plan comparison. Scrolls horizontally inside its own container on small screens (never the page). */
/** `hide`: rows about things customers cannot use yet (the pricing page decides: staff-only studios, the API before ready.developers). */
/** `soon`: rows about things not built yet (config/availability PLAN_SOON_FLAGS): where a plan would have it, the cell says 🔒 «coming soon». */
export function ComparisonTable({ hide = [], soon = [] }: { hide?: readonly string[]; soon?: readonly string[] }) {
  const rows = comparisonRows.filter((r) => !hide.includes(r));
  const t = useTranslations('pricing.compare');
  const locale = useLocale();
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface-1 [contain:paint]" role="region" aria-label={t('title')} tabIndex={0}>
      <table className="w-full min-w-[760px] border-collapse text-start">
        <caption className="sr-only">{t('title')}</caption>
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className="sticky start-0 z-10 bg-surface-1 px-4 py-4 text-start t-label text-text-muted">{t('feature')}</th>
            {plans.map((p) => (
              <th key={p.id} scope="col" className={cn('px-4 py-4 text-center text-[15px] font-semibold', p.popular && 'bg-surface-2')}>
                {l10n(p.name, locale)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row} className="border-b border-line last:border-b-0">
              <th scope="row" className="sticky start-0 z-10 bg-surface-1 px-4 py-3.5 text-start t-body font-medium text-text">{t(`rows.${row}`)}</th>
              {plans.map((p) => {
                const v = planFeature(p, row);
                return (
                  <td key={p.id} className={cn('px-4 py-3.5 text-center t-body', p.popular && 'bg-surface-2')}>
                    {soon.includes(row) && (v === true || (row === 'teamSeats' && Number(v) > 1)) ? (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap t-caption text-text-muted" data-testid={`compare-soon-${row}-${p.id}`}>
                        <Lock className="size-3.5" aria-hidden />{t('lineSoon')}
                      </span>
                    ) : typeof v === 'boolean' ? (
                      v ? <><Check className="mx-auto size-4 text-success" aria-hidden /><span className="sr-only">{t('yes')}</span></> : <><Minus className="mx-auto size-4 text-text-muted" aria-hidden /><span className="sr-only">{t('no')}</span></>
                    ) : row === 'monthlyCredits' || row === 'trialCredits' ? (
                      <Credits value={fmtNumber(Number(v), locale)} className="text-ember-ink" />
                    ) : (
                      <span className="font-mono text-[14px]" dir="ltr">{typeof v === 'number' ? fmtNumber(v, locale) : v}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
