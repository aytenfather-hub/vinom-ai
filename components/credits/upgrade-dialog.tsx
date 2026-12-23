'use client';
import { pathPrefix } from '@/i18n/routing';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Check, Minus } from 'lucide-react';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useDemoCheckout, usePaymentsLive } from '@/lib/use-payments';
import { useFlags } from '@/lib/api/catalog';
import { boostNotReady } from '@/config/availability';
import { CheckoutDialog, ProviderLine, type CheckoutItem } from '@/components/billing/checkout-dialog';
import { Segmented } from '@/components/ui/controls';
import { Badge } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { PaymentsClosedNote } from './closed-note';
import { plans } from '@/config/plans';
import { useMe } from '@/lib/api/hooks';
import { cn, fmtMoney, l10n } from '@/lib/utils';
import type { BillingInterval, PlanId } from '@/lib/types';

/** The reason line. A reason whose sentence needs a value it was not given (the model's name…) uses its general line instead. */
function reasonText(reason: string | undefined, values: Record<string, string | number> | undefined, t: ReturnType<typeof useTranslations<'credits'>>) {
  if (!reason) return t('upgrade.subtitle');
  const v = values ?? {};
  if (reason === 'model_locked' && !v.model) return t('upgrade.reason.model_locked_any');
  if (reason === 'character_limit' && (v.limit === undefined || !v.plan)) return t('upgrade.reason.feature_locked');
  if (!t.has(`upgrade.reason.${reason}` as never)) return t('upgrade.subtitle');
  return t(`upgrade.reason.${reason}` as never, v as never);
}

/** Paywall / plan comparison. Shown on locked features, low credits, or header "Upgrade". */
export function UpgradeDialog({ open, onOpenChange, reason, values }: { open: boolean; onOpenChange: (v: boolean) => void; reason?: string; values?: Record<string, string | number> }) {
  const t = useTranslations('credits');
  const tp = useTranslations('pricing');
  const locale = useLocale();
  const { data: me } = useMe();
  const [interval, setInterval] = React.useState<BillingInterval>('yearly');
  const live = usePaymentsLive();
  const boostOpen = !boostNotReady(useFlags());
  const demo = useDemoCheckout();
  const [checkout, setCheckout] = React.useState<CheckoutItem | null>(null);
  const choose = (planId: string) => {
    if (!me) { window.location.href = pathPrefix(locale) + '/signup'; return; }
    setCheckout({ kind: 'subscription', planId: planId as PlanId, interval });
  };
  const paid = plans.filter((p) => p.id !== 'free');
  return (
    <>
    <CheckoutDialog item={checkout} open={!!checkout} onOpenChange={(v) => { if (!v) setCheckout(null); }} onDone={() => { toast.success(t('upgrade.success')); onOpenChange(false); }} />
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl">
        <DialogHeader>
          <DialogTitle>{t('upgrade.title')}</DialogTitle>
          <DialogDescription data-testid="upgrade-reason">{reasonText(reason, values, t)}</DialogDescription>
          <div className="pt-3">
            <Segmented value={interval} onChange={setInterval} options={[{ value: 'monthly', label: tp('monthly') }, { value: 'yearly', label: <>{tp('yearly')} <Badge variant="new">{tp('save')}</Badge></> }]} ariaLabel={tp('interval')} />
          </div>
        </DialogHeader>
        <DialogBody>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {paid.map((p) => {
              const current = me?.plan.id === p.id;
              const price = interval === 'yearly' ? p.priceYearly : p.priceMonthly;
              return (
                <div key={p.id} className={cn('flex flex-col gap-3 rounded-lg border p-4', p.popular ? 'border-ember' : 'border-line')}>
                  <div className="flex items-center justify-between">
                    <span className="text-[16px] font-semibold">{l10n(p.name, locale)}</span>
                    {p.popular ? <Badge variant="new">{tp('popular')}</Badge> : null}
                  </div>
                  <div className="flex items-baseline gap-1"><span className="font-mono text-[28px] font-semibold">{fmtMoney(price, locale)}</span><span className="t-caption text-text-muted">{tp('perMonth')}</span></div>
                  <Credits value={`${p.monthlyCredits.toLocaleString('en-US')} ${tp('creditsMo')}`} className="text-ember-ink" />
                  <ul className="flex flex-col gap-1.5 t-caption text-text-muted">
                    <li className="flex items-center gap-2"><Check className="size-3.5 text-success" />{tp('feat.concurrency', { n: p.concurrency })}</li>
                    <li className="flex items-center gap-2"><Check className="size-3.5 text-success" />{tp('feat.resolution', { r: p.maxResolution })}</li>
                    {boostOpen ? <li className="flex items-center gap-2">{p.boostSpeed ? <Check className="size-3.5 text-success" /> : <Minus className="size-3.5" />}{tp('feat.boost')}</li> : null}
                    <li className="flex items-center gap-2"><Check className="size-3.5 text-success" />{tp('feat.noWatermark')}</li>
                  </ul>
                  {live || current ? (
                    <Button variant={p.popular ? 'primary' : 'secondary'} className="mt-auto" disabled={current} onClick={() => choose(p.id)}>
                      {current ? tp('current') : tp('choose', { plan: l10n(p.name, locale) })}
                    </Button>
                  ) : null}
                </div>
              );
            })}
          </div>
          {demo && <p className="mt-4 t-caption text-text-muted">{t('topup.mockNotice')}</p>}
          {live ? <ProviderLine className="mt-4" /> : <PaymentsClosedNote className="mt-4 t-body" />}
        </DialogBody>
      </DialogContent>
    </Dialog>
    </>
  );
}
