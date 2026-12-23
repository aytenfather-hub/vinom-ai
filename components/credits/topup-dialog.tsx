'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { PaymentsClosedNote } from './closed-note';
import { toast } from 'sonner';
import { Check } from 'lucide-react';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useDemoCheckout, usePaymentsLive } from '@/lib/use-payments';
import { CheckoutDialog, ProviderLine, type CheckoutItem } from '@/components/billing/checkout-dialog';
import { Credits } from '@/components/ui/spark';
import { Badge } from '@/components/ui/badge';
import { topUpPacks } from '@/config/plans';
import { useMe } from '@/lib/api/hooks';
import { cn, fmtMoney } from '@/lib/utils';
import { useUi } from '@/lib/stores/ui';

export function TopUpDialog({ open, onOpenChange, needed }: { open: boolean; onOpenChange: (v: boolean) => void; needed?: number }) {
  const t = useTranslations('credits');
  const live = usePaymentsLive();
  const locale = useLocale();
  const { data: me } = useMe();
  const [sel, setSel] = React.useState<string>('pack-500');
  const demo = useDemoCheckout();
  const [checkout, setCheckout] = React.useState<CheckoutItem | null>(null);
  const openModal = useUi((s) => s.openModal);
  const pack = topUpPacks.find((p) => p.id === sel)!;
  const buy = () => setCheckout({ kind: 'credits', packId: sel });
  return (
    <>
    <CheckoutDialog
      item={checkout}
      open={!!checkout}
      onOpenChange={(v) => { if (!v) setCheckout(null); }}
      onDone={() => { toast.success(t('topup.success', { n: pack.credits + pack.bonus })); onOpenChange(false); }}
    />
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{t('topup.title')}</DialogTitle>
          <DialogDescription>
            {needed ? t('topup.needed', { needed, balance: me?.wallet.balance ?? 0 }) : t('topup.subtitle', { balance: me?.wallet.balance ?? 0 })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {!live ? <PaymentsClosedNote className="t-body" /> : <>
          <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label={t('topup.title')}>
            {topUpPacks.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={sel === p.id}
                onClick={() => setSel(p.id)}
                className={cn('relative flex flex-col items-start gap-2 rounded-md border p-4 text-start transition-colors', sel === p.id ? 'border-text bg-surface-2' : 'border-line hover:bg-surface-2')}
              >
                {'popular' in p && p.popular ? <Badge variant="new" className="absolute end-3 top-3">{t('topup.best')}</Badge> : null}
                <Credits value={p.credits.toLocaleString('en-US')} className="text-[20px] text-text" sparkClassName="text-ember-ink" />
                {p.bonus ? <span className="t-caption text-success">+{p.bonus} {t('topup.bonus')}</span> : <span className="t-caption text-text-muted">&nbsp;</span>}
                <span className="t-label text-text-muted">{fmtMoney(p.priceUsd, locale)}</span>
                {sel === p.id && <Check className="absolute bottom-3 end-3 size-4 text-text" />}
              </button>
            ))}
          </div>
          {demo && <p className="mt-4 t-caption text-text-muted">{t('topup.mockNotice')}</p>}
          <ProviderLine className="mt-4" />
          <button type="button" className="mt-2 t-label text-ember-ink hover:underline" onClick={() => openModal('upgrade')}>{t('topup.orUpgrade')}</button>
          </>}
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
          {live ? <Button variant="primary" onClick={buy} data-testid="topup-buy">
            {t('topup.buy', { price: locale === 'ar' ? `\u2066${fmtMoney(pack.priceUsd, locale)}\u2069` : fmtMoney(pack.priceUsd, locale) })}
          </Button> : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}
