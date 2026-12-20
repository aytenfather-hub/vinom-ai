'use client';
import { DemoOnly } from '@/components/providers/demo-only';
import { pathPrefix } from '@/i18n/routing';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Check, Minus } from 'lucide-react';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { usePaymentsLive } from '@/lib/use-payments';
import { Segmented } from '@/components/ui/controls';
import { Badge } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { plans } from '@/config/plans';
import { useMe, useSubscribe } from '@/lib/api/hooks';
import { cn, fmtMoney, l10n } from '@/lib/utils';
import type { BillingInterval } from '@/lib/types';

/** Paywall / plan comparison. Shown on locked features, low credits, or header "Upgrade". */
export function UpgradeDialog({ open, onOpenChange, reason }: { open: boolean; onOpenChange: (v: boolean) => void; reason?: string }) {
  const t = useTranslations('credits');
  const tp = useTranslations('pricing');
  const locale = useLocale();
  const { data: me } = useMe();
  const [interval, setInterval] = React.useState<BillingInterval>('yearly');
  const sub = useSubscribe();
  const live = usePaymentsLive();
  const choose = async (planId: string) => {
    if (!me) { window.location.href = pathPrefix(locale) + '/signup'; return; }
    try {
      await sub.mutateAsync({ planId, interval });
      toast.success(t('upgrade.success'));
      onOpenChange(false);
    } catch {
      toast.error(t('upgrade.error'));
    }
  };
  const paid = plans.filter((p) => p.id !== 'free');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl">
        <DialogHeader>
          <DialogTitle>{t('upgrade.title')}</DialogTitle>
          <DialogDescription>{reason ? t(`upgrade.reason.${reason}` as never) : t('upgrade.subtitle')}</DialogDescription>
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
                    <li className="flex items-center gap-2">{p.boostSpeed ? <Check className="size-3.5 text-success" /> : <Minus className="size-3.5" />}{tp('feat.boost')}</li>
                    <li className="flex items-center gap-2"><Check className="size-3.5 text-success" />{tp('feat.noWatermark')}</li>
                  </ul>
                  <Button variant={p.popular ? 'primary' : 'secondary'} className="mt-auto" disabled={current || !live || sub.isPending} onClick={() => choose(p.id)}>
                    {current ? tp('current') : !live ? tp('soon') : tp('choose', { plan: l10n(p.name, locale) })}
                  </Button>
                </div>
              );
            })}
          </div>
          <DemoOnly><p className="mt-4 t-caption text-text-muted">{t('topup.mockNotice')}</p></DemoOnly>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
