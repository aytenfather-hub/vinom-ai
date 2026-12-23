import { useLocale, useTranslations } from 'next-intl';
import { Check, Minus } from 'lucide-react';
import { comparisonRows, planFeature, plans } from '@/config/plans';
import { FREE_IMAGE_MAX, FREE_VIDEO_MAX } from '@/config/plan-models';
import { Credits } from '@/components/ui/spark';
import { cn, fmtNumber, l10n } from '@/lib/utils';

/** Full plan comparison. Scrolls horizontally inside its own container on small screens (never the page). */
/** `hide`: rows about things customers cannot use yet (the pricing page decides: staff-only studios, the API before ready.developers). */
export function ComparisonTable({ hide = [] }: { hide?: readonly string[] }) {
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
                    {row === 'allModels' && v === false ? (
                      <span className="t-caption text-text-muted">{t('modelsFree')}</span>
                    ) : typeof v === 'boolean' ? (
                      v ? <><Check className="mx-auto size-4 text-success" aria-hidden /><span className="sr-only">{t('yes')}</span></> : <><Minus className="mx-auto size-4 text-text-muted" aria-hidden /><span className="sr-only">{t('no')}</span></>
                    ) : row === 'monthlyCredits' || row === 'dailyFreeCredits' ? (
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
      {rows.includes('allModels') ? (
        <p className="border-t border-line px-4 py-3 t-caption text-text-muted" data-testid="models-rule">{t('modelsRule', { image: FREE_IMAGE_MAX, video: FREE_VIDEO_MAX })}</p>
      ) : null}
    </div>
  );
}
