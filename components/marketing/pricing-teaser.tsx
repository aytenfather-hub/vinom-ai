import { useLocale, useTranslations } from 'next-intl';
import { Check } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { getPlan } from '@/config/plans';
import { cn, fmtMoney, fmtNumber, l10n } from '@/lib/utils';

/** Short pricing on the home page: Free, Pro (popular), Ultimate → /pricing. */
export function PricingTeaser() {
  const t = useTranslations('home.pricing');
  const tp = useTranslations('pricing');
  const locale = useLocale();
  const list = (['free', 'pro', 'ultimate'] as const).map(getPlan);
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {list.map((p) => (
        <div key={p.id} data-reveal className={cn('relative flex flex-col gap-4 rounded-lg border bg-surface-1 p-6', p.popular ? 'border-ember shadow-ember' : 'border-line')}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[18px] font-semibold">{l10n(p.name, locale)}</h3>
            {p.popular ? <Badge variant="new">{tp('popular')}</Badge> : null}
          </div>
          <p className="t-caption text-text-muted">{l10n(p.tagline, locale)}</p>
          <div className="flex items-baseline gap-1">
            <span className="font-mono text-[34px] font-semibold leading-none">{fmtMoney(p.priceMonthly, locale)}</span>
            {p.priceMonthly ? <span className="t-caption text-text-muted">{tp('perMonth')}</span> : <span className="t-caption text-text-muted">{t('free')}</span>}
          </div>
          <ul className="flex flex-col gap-2 t-body text-text-muted">
            <li className="flex items-center gap-2">
              <Check className="size-4 text-success" aria-hidden />
              {p.monthlyCredits ? <span className="inline-flex items-center gap-1"><Credits value={fmtNumber(p.monthlyCredits, locale)} className="text-ember-ink" /> {tp('creditsMo')}</span> : t('daily', { n: p.trialCredits ?? p.dailyFreeCredits ?? 0 })}
            </li>
            <li className="flex items-center gap-2"><Check className="size-4 text-success" aria-hidden />{tp('feat.resolution', { r: p.maxResolution })}</li>
            <li className="flex items-center gap-2"><Check className="size-4 text-success" aria-hidden />{tp('feat.concurrency', { n: p.concurrency })}</li>
          </ul>
          <Button asChild variant={p.popular ? 'primary' : 'secondary'} size="lg" className="mt-auto">
            <Link href="/pricing">{t('see', { plan: l10n(p.name, locale) })}</Link>
          </Button>
        </div>
      ))}
    </div>
  );
}
