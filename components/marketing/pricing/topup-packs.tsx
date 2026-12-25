'use client';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { topUpPacks } from '@/config/plans';
import { useMe } from '@/lib/api/hooks';
import { usePaymentsLive } from '@/lib/use-payments';
import { useUi } from '@/lib/stores/ui';
import { cn, fmtMoney, fmtNumber } from '@/lib/utils';
import { PaymentsClosedNote } from '@/components/credits/closed-note';

/** Credit packs. Signed-in → opens the global Top-up modal; signed-out → /login. */
/** `serverOpen`: the `payments.live` switch as the page's server saw it (so the first HTML already tells the truth) */
export function TopUpPacks({ serverOpen }: { serverOpen?: boolean } = {}) {
  const t = useTranslations('pricing.topup');
  const locale = useLocale();
  const { data: me } = useMe();
  const live = usePaymentsLive(serverOpen);
  const openModal = useUi((s) => s.openModal);
  return (
    <div className="grid gap-4 xs:grid-cols-2 lg:grid-cols-4">
      {topUpPacks.map((p) => {
        const popular = 'popular' in p && p.popular;
        return (
          <div key={p.id} data-testid={`pack-${p.id}`} className={cn('flex flex-col gap-4 rounded-lg border bg-surface-1 p-5', popular ? 'border-ember' : 'border-line')}>
            <div className="flex min-h-5 items-center justify-between gap-2">
              {p.bonus ? <Badge variant="success">{t('bonus', { n: fmtNumber(p.bonus, locale) })}</Badge> : <span />}
              {popular ? <Badge variant="new">{t('best')}</Badge> : null}
            </div>
            <Credits value={fmtNumber(p.credits, locale)} className="text-[30px] text-ember-ink" />
            <div className="flex flex-col gap-0.5">
              <span className="font-mono text-[20px] font-semibold">{fmtMoney(p.priceUsd, locale)}</span>
              <span className="t-caption text-text-muted">{t('perCredit', { price: `\u2066${fmtMoney((p.priceUsd / (p.credits + p.bonus)) * 100, locale)}\u2069` })}</span>
            </div>
            {!live ? null : me ? (
              <Button variant="secondary" className="mt-auto w-full" onClick={() => openModal('topup')} data-testid={`pack-buy-${p.id}`}>{t('buy')}</Button>
            ) : (
              <Button asChild variant="secondary" className="mt-auto w-full" data-testid={`pack-buy-${p.id}`}><Link href="/login">{t('login')}</Link></Button>
            )}
          </div>
        );
      })}
      {!live ? <PaymentsClosedNote className="xs:col-span-2 lg:col-span-4" /> : null}
    </div>
  );
}
