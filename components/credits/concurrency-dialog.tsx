'use client';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Gauge, Zap } from 'lucide-react';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { concurrencyAddOns } from '@/config/plans';
import { multipliers } from '@/config/price-table';
import { useMe } from '@/lib/api/hooks';
import { useUi } from '@/lib/stores/ui';
import { fmtMoney } from '@/lib/utils';
import { useIsDemo } from '@/components/providers/demo-only';

/** "Increase concurrent generations" and "Boost speed" explainer dialogs. Add-ons are not sold on their own yet: on a real site the choice opens the plan upgrade. */
export function ConcurrencyDialog({ open, onOpenChange, kind }: { open: boolean; onOpenChange: (v: boolean) => void; kind: 'concurrency' | 'boost' }) {
  const t = useTranslations('credits');
  const locale = useLocale();
  const { data: me } = useMe();
  const openModal = useUi((s) => s.openModal);
  const isDemo = useIsDemo();
  if (kind === 'boost') {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Zap className="size-5 text-ember-ink" />{t('boost.title')}</DialogTitle>
            <DialogDescription>{me?.plan.boostSpeed ? t('boost.included') : t('boost.payPerUse', { x: multipliers.boost })}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
            {!me?.plan.boostSpeed && <Button variant="primary" onClick={() => openModal('upgrade')}>{t('boost.cta')}</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Gauge className="size-5 text-ember-ink" />{t('concurrency.title')}</DialogTitle>
          <DialogDescription>{t('concurrency.current', { n: me?.plan.concurrency ?? 1 })}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-2">
          {concurrencyAddOns.map((a) => (
            <button key={a.id} type="button" onClick={() => { onOpenChange(false); if (isDemo) toast.success(t('concurrency.added', { n: a.extra })); else openModal('upgrade'); }} className="flex items-center justify-between rounded-md border border-line p-3 text-start hover:bg-surface-2">
              <span className="t-label">{t('concurrency.addon', { n: a.extra })}</span>
              <span className="t-caption text-text-muted">{fmtMoney(a.priceUsd, locale)}{t('concurrency.perMonth')}</span>
            </button>
          ))}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
