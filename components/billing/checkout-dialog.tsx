'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Lock, RefreshCcw } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/controls';
import { getPlan, topUpPacks } from '@/config/plans';
import { LEGAL_PATHS } from '@/config/company';
import { useDemoCheckout, usePaymentsTest } from '@/lib/use-payments';
import { useSubscribe, useTopUp } from '@/lib/api/hooks';
import { cn, fmtMoney, l10n } from '@/lib/utils';
import type { PlanId } from '@/lib/types';

export type CheckoutItem =
  | { kind: 'credits'; packId: string }
  | { kind: 'subscription'; planId: PlanId; interval: 'monthly' | 'yearly' };

/** The "VINOM is provided by Rival Shop Ltd" line with Terms/Privacy/Refund Policy links, shown right above every pay button. */
export function ProviderLine({ className }: { className?: string }) {
  const t = useTranslations('credits.checkout');
  return (
    <p className={cn('t-caption text-text-muted', className)} data-testid="checkout-provider-line">
      {t.rich('provider', {
        terms: (c) => <Link href={LEGAL_PATHS.terms} className="underline underline-offset-2 hover:text-text" target="_blank">{c}</Link>,
        privacy: (c) => <Link href={LEGAL_PATHS.privacy} className="underline underline-offset-2 hover:text-text" target="_blank">{c}</Link>,
        refunds: (c) => <Link href={LEGAL_PATHS.refunds} className="underline underline-offset-2 hover:text-text" target="_blank">{c}</Link>,
      })}
    </p>
  );
}

/** A policy link inside the agreement box: opens in a new tab and does not tick the box. */
function PolicyLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()} className="underline underline-offset-2 hover:text-text">
      {children}
    </Link>
  );
}

function nextRenewal(yearly: boolean) {
  const d = new Date();
  if (yearly) d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d;
}

/**
 * Last step before Stripe: what is bought, the subscription box (price, billing period, automatic renewal,
 * next renewal date, how to cancel) and the UNTICKED, required immediate-access box. The server prices the
 * order again and stores the consent with it; it refuses the order without `consent: true`.
 */
export function CheckoutDialog({ item, open, onOpenChange, onDone }: { item: CheckoutItem | null; open: boolean; onOpenChange: (v: boolean) => void; onDone?: () => void }) {
  const t = useTranslations('credits.checkout');
  const tc = useTranslations('credits');
  const locale = useLocale();
  const demo = useDemoCheckout();
  const test = usePaymentsTest();
  const topUp = useTopUp();
  const subscribe = useSubscribe();
  const [agreed, setAgreed] = React.useState(false);
  const [showError, setShowError] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (open) { setAgreed(false); setShowError(false); setBusy(false); }
  }, [open, item]);
  if (!item) return null;

  const pack = item.kind === 'credits' ? topUpPacks.find((p) => p.id === item.packId) : undefined;
  const plan = item.kind === 'subscription' ? getPlan(item.planId) : undefined;
  const yearly = item.kind === 'subscription' && item.interval === 'yearly';
  const amount = pack ? pack.priceUsd : plan ? (yearly ? plan.priceYearly * 12 : plan.priceMonthly) : 0;
  const name = pack
    ? `${(pack.credits + pack.bonus).toLocaleString('en-US')} ✦`
    : plan
      ? `${l10n(plan.name, locale)} · ${yearly ? t('subBox.yearly') : t('subBox.monthly')}`
      : '';
  const price = fmtMoney(amount, locale);
  const renew = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { dateStyle: 'long' }).format(nextRenewal(yearly));

  const pay = async () => {
    if (!agreed) { setShowError(true); return; }
    setBusy(true);
    try {
      if (demo) {
        // local demo: mock checkout, nothing is charged
        if (item.kind === 'credits') await topUp.mutateAsync(item.packId);
        else await subscribe.mutateAsync({ planId: item.planId, interval: item.interval });
        onDone?.();
        onOpenChange(false);
        return;
      }
      const body = item.kind === 'credits'
        ? { kind: 'credits', packId: item.packId, consent: true, locale }
        : { kind: 'subscription', planId: item.planId, interval: item.interval === 'yearly' ? 'year' : 'month', consent: true, locale };
      const res = await fetch('/api/billing/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: { code?: string } };
      if (res.ok && json.url && /^https:\/\/checkout\.stripe\.com\//.test(json.url)) {
        window.location.assign(json.url);
        return;
      }
      toast.error(json.error?.code === 'has_subscription' ? t('hasSubscription') : t('error'));
      setBusy(false);
    } catch {
      toast.error(t('error'));
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent size="md" data-testid="checkout-dialog">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('subtitle')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4 rounded-md border border-line bg-surface-2 px-4 py-3">
            <div className="flex flex-col">
              <span className="t-caption text-text-muted">{t('item')}</span>
              <span className="font-semibold">{name}</span>
            </div>
            <div className="flex flex-col items-end">
              <span className="t-caption text-text-muted">{plan ? t('subBox.price') : t('total')}</span>
              <span className="font-mono text-[20px] font-semibold" data-testid="checkout-price">{price}</span>
            </div>
          </div>

          {plan && (
            <section className="rounded-md border border-ember/40 bg-ember/5 p-4" data-testid="checkout-subscription-box" aria-labelledby="sub-box-title">
              <h3 id="sub-box-title" className="flex items-center gap-2 font-semibold"><RefreshCcw className="size-4 text-ember-ink" aria-hidden />{t('subBox.title')}</h3>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 t-caption">
                <dt className="text-text-muted">{t('subBox.price')}</dt>
                <dd className="text-end font-semibold">{price}</dd>
                <dt className="text-text-muted">{t('subBox.billing')}</dt>
                <dd className="text-end">{yearly ? t('subBox.yearly') : t('subBox.monthly')}</dd>
                <dt className="text-text-muted">{t('subBox.renews')}</dt>
                <dd className="text-end">{t('subBox.renewsBody')}</dd>
                <dt className="text-text-muted">{t('subBox.next')}</dt>
                <dd className="text-end font-semibold" data-testid="checkout-next-renewal">{renew}</dd>
                <dt className="text-text-muted">{t('subBox.cancel')}</dt>
                <dd className="text-end">{t('subBox.cancelBody')}</dd>
              </dl>
            </section>
          )}

          <label className={cn('flex cursor-pointer items-start gap-3 rounded-md border p-3', showError && !agreed ? 'border-danger' : 'border-line')}>
            <Checkbox
              checked={agreed}
              onCheckedChange={(v) => { setAgreed(v === true); if (v === true) setShowError(false); }}
              aria-required="true"
              aria-invalid={showError && !agreed}
              data-testid="checkout-consent"
              className="mt-0.5"
            />
            <span className="t-label" data-testid="checkout-agreement">
              {t.rich('agreement.lead', {
                terms: (c) => <PolicyLink href={LEGAL_PATHS.terms}>{c}</PolicyLink>,
                refunds: (c) => <PolicyLink href={LEGAL_PATHS.refunds}>{c}</PolicyLink>,
                privacy: (c) => <PolicyLink href={LEGAL_PATHS.privacy}>{c}</PolicyLink>,
                aup: (c) => <PolicyLink href={LEGAL_PATHS.acceptableUse}>{c}</PolicyLink>,
              })}
              <ul className="mt-2 list-disc space-y-1 ps-5 t-caption text-text-muted">
                {(plan ? (['renewal', 'immediate', 'ai', 'aup'] as const) : (['immediate', 'ai', 'aup'] as const)).map((k) => (
                  <li key={k} data-testid={`agreement-${k}`}>{t(`agreement.${k}`)}</li>
                ))}
              </ul>
            </span>
          </label>
          {showError && !agreed && <p role="alert" className="-mt-2 t-caption text-danger">{t('consentRequired')}</p>}

          {test && <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 t-caption" data-testid="checkout-test-mode">{t('testMode')}</p>}
          <ProviderLine />
          <p className="flex items-center gap-1.5 t-caption text-text-muted"><Lock className="size-3.5" aria-hidden />{t('secure')}</p>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>{tc('cancel')}</Button>
          <Button variant="primary" onClick={pay} disabled={busy} data-testid="checkout-pay">
            {busy ? t('redirecting') : t('pay', { price: locale === 'ar' ? `\u2066${price}\u2069` : price })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
