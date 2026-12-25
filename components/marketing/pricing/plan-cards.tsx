'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Check, Lock, Minus } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Segmented } from '@/components/ui/controls';
import { Credits } from '@/components/ui/spark';
import { plans } from '@/config/plans';
import { useMe } from '@/lib/api/hooks';
import { useDemoCheckout, usePaymentsLive } from '@/lib/use-payments';
import { CheckoutDialog, ProviderLine, type CheckoutItem } from '@/components/billing/checkout-dialog';
import type { BillingInterval, Plan } from '@/lib/types';
import { cn, fmtMoney, fmtNumber, l10n } from '@/lib/utils';
import { PaymentsClosedNote } from '@/components/credits/closed-note';
import { useFlags } from '@/lib/api/catalog';
import { boostNotReady, pageNotReady, planLineSoon, staffOnlySection } from '@/config/availability';

/** A plan line for something not built yet: 🔒 + «coming soon», never a tick (config/availability PLAN_SOON_FLAGS). */
function SoonFeature({ children, soon, testId }: { children: React.ReactNode; soon: string; testId?: string }) {
  return (
    <li className="flex items-start gap-2 text-text-muted" data-testid={testId}>
      <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children} <span className="whitespace-nowrap text-ember-ink">· {soon}</span></span>
    </li>
  );
}

function Feature({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className={cn('flex items-start gap-2', !ok && 'text-text-muted')}>
      {ok ? <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> : <Minus className="mt-0.5 size-4 shrink-0" aria-hidden />}
      <span>{children}</span>
    </li>
  );
}

/** Plan cards with the monthly/yearly toggle. Signed-out → /signup?plan=…; signed-in → mock subscribe + toast. */
/** `serverOpen`: the `payments.live` switch as the page's server saw it (so the first HTML already tells the truth) */
export function PlanCards({ serverOpen, estimate }: { serverOpen?: boolean; estimate?: { image?: { name: string; label: string; total: number }; video?: { name: string; label: string; total: number } } } = {}) {
  const t = useTranslations('pricing');
  const locale = useLocale();
  const { data: me } = useMe();
  const live = usePaymentsLive(serverOpen);
  const demo = useDemoCheckout();
  const flags = useFlags();
  const filmOpen = !staffOnlySection('/app/film');
  const apiOpen = !pageNotReady('/developers', flags);
  const boostOpen = !boostNotReady(flags);
  const [interval, setInterval] = React.useState<BillingInterval>('yearly');
  const [checkout, setCheckout] = React.useState<(CheckoutItem & { name: string }) | null>(null);

  const choose = (p: Plan) => setCheckout({ kind: 'subscription', planId: p.id, interval, name: l10n(p.name, locale) });

  return (
    <div className="flex flex-col items-center gap-8">
      <CheckoutDialog
        item={checkout}
        open={!!checkout}
        onOpenChange={(v) => { if (!v) setCheckout(null); }}
        onDone={() => toast.success(t('subscribed', { plan: checkout?.name ?? '' }))}
      />
      <Segmented
        value={interval}
        onChange={setInterval}
        ariaLabel={t('interval')}
        layoutId="pricing-interval"
        options={[
          { value: 'monthly', label: <span data-testid="interval-monthly">{t('monthly')}</span> },
          { value: 'yearly', label: <span data-testid="interval-yearly" className="inline-flex items-center gap-1.5">{t('yearly')} <Badge variant="new">{t('save')}</Badge></span> },
        ]}
      />
      <div className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {plans.map((p) => {
          const price = interval === 'yearly' ? p.priceYearly : p.priceMonthly;
          const current = me?.plan.id === p.id;
          const name = l10n(p.name, locale);
          return (
            <div
              key={p.id}
              data-testid={`plan-${p.id}`}
              className={cn('relative flex flex-col gap-5 rounded-lg border bg-surface-1 p-5', p.popular ? 'border-ember shadow-ember' : 'border-line')}
            >
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[18px] font-semibold">{name}</h2>
                  {p.popular ? <Badge variant="new">{t('popular')}</Badge> : null}
                </div>
                <p className="min-h-10 t-caption text-text-muted">{l10n(p.tagline, locale)}</p>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline gap-1">
                  <span className="font-mono text-[36px] font-semibold leading-none" data-testid={`price-${p.id}`}>{fmtMoney(price, locale)}</span>
                  {p.priceMonthly ? <span className="t-caption text-text-muted">{t('perMonth')}</span> : null}
                </div>
                <span className="min-h-5 t-caption text-text-muted">
                  {!p.priceMonthly ? t('freeForever') : interval === 'yearly' ? t('billedYearly', { total: fmtMoney(p.priceYearly * 12, locale) }) : t('billedMonthly')}
                </span>
              </div>
              <div className="rounded-md bg-surface-2 px-3 py-2.5 t-label">
                {p.monthlyCredits ? (
                  <span className="inline-flex flex-wrap items-center gap-1.5"><Credits value={fmtNumber(p.monthlyCredits, locale)} className="text-ember-ink" /> <span className="text-text-muted">{t('creditsMo')}</span></span>
                ) : (
                  <span className="inline-flex items-center gap-1.5"><Credits value={p.trialCredits ?? p.dailyFreeCredits ?? 0} className="text-ember-ink" /> <span className="text-text-muted">{t('creditsDay')}</span></span>
                )}
                {estimate && (estimate.video || estimate.image) ? (() => {
                  const credits = p.monthlyCredits || p.trialCredits || p.dailyFreeCredits || 0;
                  const v = estimate.video ? Math.floor(credits / estimate.video.total) : 0;
                  const i = estimate.image ? Math.floor(credits / estimate.image.total) : 0;
                  return credits > 0 && (v > 0 || i > 0) ? (
                    <p className="mt-1 t-caption text-text-muted" data-testid={`plan-estimate-${p.id}`}>
                      {t('estimate', { videos: fmtNumber(v, locale), images: fmtNumber(i, locale), v, i })}
                    </p>
                  ) : null;
                })() : null}
              </div>
              <ul className="flex flex-col gap-2 t-caption text-text">
                <Feature ok>{t('feat.concurrency', { n: p.concurrency })}</Feature>
                <Feature ok>{t('feat.resolution', { r: p.maxResolution })}</Feature>
                {boostOpen ? <Feature ok={p.boostSpeed}>{t('feat.boost')}</Feature> : null}
                <Feature ok={!p.watermark}>{p.watermark ? t('featWatermark') : t('feat.noWatermark')}</Feature>
                <Feature ok={p.commercialUse}>{t('featCommercial')}</Feature>
                {/* promised only once customers can use them: Film Studio (staff-only now) and the public API (ready.developers) */}
                {filmOpen ? <Feature ok={['pro', 'ultimate', 'business'].includes(p.id)}>{t('featFilm')}</Feature> : null}
                {apiOpen ? <Feature ok={['ultimate', 'business'].includes(p.id)}>{t('featApi')}</Feature> : null}
                {p.teamSeats > 1 ? (
                  planLineSoon('teamSeats', flags)
                    ? <SoonFeature soon={t('lineSoon')} testId={`plan-soon-seats-${p.id}`}>{t('featSeats', { n: p.teamSeats })}</SoonFeature>
                    : <Feature ok>{t('featSeats', { n: p.teamSeats })}</Feature>
                ) : null}
              </ul>
              <div className="mt-auto pt-1">
                {!live && p.id !== 'free' ? (
                  // paid plans are not on sale yet (`payments.live` off): no button that cannot be used
                  null
                ) : !me ? (
                  <Button asChild variant={p.popular ? 'primary' : 'secondary'} size="lg" className="w-full" data-testid={`plan-cta-${p.id}`}>
                    <Link href={p.id === 'free' ? '/signup' : `/signup?plan=${p.id}&interval=${interval}`}>{p.id === 'free' ? t('startFree') : t('getPlan', { plan: name })}</Link>
                  </Button>
                ) : (
                  <Button
                    variant={p.popular && !current ? 'primary' : 'secondary'}
                    size="lg"
                    className="w-full"
                    disabled={current}
                    onClick={() => choose(p)}
                    data-testid={`plan-cta-${p.id}`}
                  >
                    {current ? t('current') : t('choose', { plan: name })}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-col items-center gap-1 text-center">
        <p className="inline-flex items-center gap-1.5 t-label text-text" data-testid="failed-free"><Check className="size-4 text-success" aria-hidden />{t('failedFree')}</p>
        {estimate && (estimate.video || estimate.image) ? (
          <p className="max-w-2xl t-caption text-text-muted" data-testid="estimate-note">
            {t('estimateNote', { video: estimate.video ? `${estimate.video.name} (${estimate.video.label})` : '—', image: estimate.image ? `${estimate.image.name} (${estimate.image.label})` : '—' })}
          </p>
        ) : null}
      </div>
      {demo && <p className="t-caption text-text-muted">{t('mockNotice')}</p>}
      {live ? <ProviderLine className="text-center" /> : <PaymentsClosedNote className="text-center" />}
    </div>
  );
}
