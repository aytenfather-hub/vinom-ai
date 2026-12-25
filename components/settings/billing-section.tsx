'use client';
import { DemoOnly } from '@/components/providers/demo-only';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Check, Download, Loader2, MoreHorizontal, Plus, Star, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge, DemoTag } from '@/components/ui/badge';
import { Field, Input } from '@/components/ui/input';
import { Checkbox, Segmented, Select } from '@/components/ui/controls';
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/menu';
import { Credits } from '@/components/ui/spark';
import { plans } from '@/config/plans';
import { qk, useMe, useSubscribe } from '@/lib/api/hooks';
import { useBilling, useBillingActions, useSettings } from '@/lib/api/settings';
import type { BillingInterval, Invoice, PaymentMethod, PlanId } from '@/lib/types';
import { COUNTRIES, billingAddressSchema, cardBrand, cardSchema, type BillingAddressForm } from './schemas';
import { invoicePdf } from './invoice-pdf';
import { SaveBar, SectionHeader, SectionSkeleton, SettingsCard, downloadBlob, useErrorText, useSaver, useSettingsForm, useToastError, useUnsavedGuard } from './kit';
import { cn, fmtDate, fmtMoney, isOpenEnded, l10n } from '@/lib/utils';
import { useSystemText } from '@/lib/i18n/system-text';
import { useDemoCheckout } from '@/lib/use-payments';
import { useUi } from '@/lib/stores/ui';
import { useQueryClient } from '@tanstack/react-query';
import { CheckoutReturnNote, RealDetailsCard, RealInvoicesCard, setPlanCancel } from './billing-real';
import { usePaymentsLive } from '@/lib/use-payments';

const BRAND_LABEL: Record<PaymentMethod['brand'], string> = { visa: 'Visa', mastercard: 'Mastercard', amex: 'Amex', mada: 'mada', applepay: 'Apple Pay' };

function ChangePlanDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = useTranslations('settings');
  const locale = useLocale();
  const toastError = useToastError();
  const { data: me } = useMe();
  const subscribe = useSubscribe();
  const [interval, setInterval] = React.useState<BillingInterval>('monthly');
  const [sel, setSel] = React.useState<PlanId>('pro');
  React.useEffect(() => {
    if (open && me) { setInterval(me.subscription.interval); setSel(me.plan.id === 'free' ? 'pro' : me.plan.id); }
  }, [open, me]);
  if (!me) return null;
  const current = me.plan.id === sel && me.subscription.interval === interval && !me.subscription.cancelAtPeriodEnd;
  const confirm = async () => {
    try {
      await subscribe.mutateAsync({ planId: sel, interval });
      toast.success(t('billing.planChanged', { plan: l10n(plans.find((p) => p.id === sel)!.name, locale) }));
      onOpenChange(false);
    } catch (e) { toastError(e); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{t('billing.changePlan')}</DialogTitle>
          <DialogDescription>{t('billing.changePlanHint')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <Segmented<BillingInterval>
            value={interval}
            onChange={setInterval}
            ariaLabel={t('billing.interval')}
            className="self-start"
            options={[{ value: 'monthly', label: t('billing.monthly') }, { value: 'yearly', label: <>{t('billing.yearly')} <Badge variant="new">−20%</Badge></> }]}
          />
          <div role="radiogroup" aria-label={t('billing.plans')} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((p) => {
              const on = sel === p.id;
              const price = interval === 'yearly' ? p.priceYearly : p.priceMonthly;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setSel(p.id)}
                  data-testid={`plan-${p.id}`}
                  className={cn('flex flex-col gap-1 rounded-md border bg-surface-2 p-3 text-start transition-colors', on ? 'border-text' : 'border-line hover:border-text-muted')}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="t-label text-text">{l10n(p.name, locale)}</span>
                    {me.plan.id === p.id ? <Badge variant="outline">{t('billing.current')}</Badge> : p.popular ? <Badge variant="pro">{t('billing.popular')}</Badge> : null}
                  </span>
                  <span className="font-mono text-[20px] font-semibold text-text" dir="ltr">{fmtMoney(price, locale)}<span className="t-caption text-text-muted">{t('billing.perMonth')}</span></span>
                  <span className="t-caption text-text-muted">{p.monthlyCredits ? <Credits value={p.monthlyCredits.toLocaleString('en-US')} className="text-text-muted" /> : t('billing.dailyCredits', { n: p.trialCredits ?? p.dailyFreeCredits ?? 0 })} {p.monthlyCredits ? t('billing.perMonthCredits') : null}</span>
                  <span className="t-caption text-text-muted">{l10n(p.tagline, locale)}</span>
                </button>
              );
            })}
          </div>
          <DemoOnly><p className="t-caption text-text-muted">{t('billing.mockNote')}</p></DemoOnly>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
          <Button variant="primary" disabled={current || subscribe.isPending} onClick={confirm} data-testid="confirm-plan">
            {subscribe.isPending ? <Loader2 className="animate-spin" /> : null}{current ? t('billing.currentPlan') : t('billing.confirmPlan')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddCardDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const t = useTranslations('settings');
  const err = useErrorText();
  const toastError = useToastError();
  const { addCard } = useBillingActions();
  const [v, setV] = React.useState({ holder: '', number: '', exp: '', cvc: '' });
  const [makeDefault, setMakeDefault] = React.useState(true);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  React.useEffect(() => { if (!open) { setV({ holder: '', number: '', exp: '', cvc: '' }); setErrors({}); setMakeDefault(true); } }, [open]);
  const set = (k: keyof typeof v, val: string) => { setV((o) => ({ ...o, [k]: val })); setErrors((e) => { const n = { ...e }; delete n[k]; return n; }); };
  const brand = cardBrand(v.number);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = cardSchema.safeParse(v);
    if (!r.success) {
      const n: Record<string, string> = {};
      for (const i of r.error.issues) { const p = String(i.path[0]); if (!n[p]) n[p] = i.message; }
      setErrors(n);
      return;
    }
    const digits = v.number.replace(/\D/g, '');
    const [mm, yy] = v.exp.split('/').map((s) => Number(s.trim()));
    try {
      // Mock tokenization: only brand + last4 + expiry leave the browser (never the full number or CVC).
      await addCard.mutateAsync({ brand: cardBrand(digits)!, last4: digits.slice(-4), expMonth: mm, expYear: 2000 + yy, holder: v.holder.trim(), makeDefault });
      toast.success(t('billing.cardAdded'));
      onOpenChange(false);
    } catch (x) { toastError(x); }
  };
  const fmtNumber = (s: string) => s.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
  const fmtExp = (s: string) => { const d = s.replace(/\D/g, '').slice(0, 4); return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{t('billing.addCard')}</DialogTitle>
          <DialogDescription>{t('billing.addCardHint')}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form id="card-form" onSubmit={submit} className="grid grid-cols-2 gap-3" noValidate>
            <Field label={t('billing.cardHolder')} htmlFor="cc-name" error={err(errors.holder)} className="col-span-2">
              <Input id="cc-name" autoComplete="cc-name" value={v.holder} onChange={(e) => set('holder', e.target.value)} aria-invalid={!!errors.holder} data-testid="cc-name" />
            </Field>
            <Field label={t('billing.cardNumber')} htmlFor="cc-number" error={err(errors.number)} className="col-span-2">
              <div className="relative">
                <Input id="cc-number" inputMode="numeric" autoComplete="cc-number" dir="ltr" className="pe-24 text-start font-mono" placeholder="4242 4242 4242 4242" value={v.number} onChange={(e) => set('number', fmtNumber(e.target.value))} aria-invalid={!!errors.number} data-testid="cc-number" />
                {brand ? <span className="absolute end-3 top-1/2 -translate-y-1/2 t-caption font-semibold text-text-muted">{BRAND_LABEL[brand]}</span> : null}
              </div>
            </Field>
            <Field label={t('billing.cardExp')} htmlFor="cc-exp" error={err(errors.exp)}>
              <Input id="cc-exp" inputMode="numeric" autoComplete="cc-exp" dir="ltr" className="text-start font-mono" placeholder="MM/YY" value={v.exp} onChange={(e) => set('exp', fmtExp(e.target.value))} aria-invalid={!!errors.exp} data-testid="cc-exp" />
            </Field>
            <Field label="CVC" htmlFor="cc-cvc" error={err(errors.cvc)}>
              <Input id="cc-cvc" inputMode="numeric" autoComplete="cc-csc" dir="ltr" className="text-start font-mono" placeholder="123" maxLength={4} value={v.cvc} onChange={(e) => set('cvc', e.target.value.replace(/\D/g, ''))} aria-invalid={!!errors.cvc} data-testid="cc-cvc" />
            </Field>
            <label className="col-span-2 flex items-center gap-2 t-label text-text-muted">
              <Checkbox checked={makeDefault} onCheckedChange={(c) => setMakeDefault(c === true)} />{t('billing.makeDefault')}
            </label>
            <DemoOnly><p className="col-span-2 t-caption text-text-muted">{t('billing.testCard')}</p></DemoOnly>
          </form>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
          <Button type="submit" form="card-form" variant="primary" disabled={addCard.isPending} data-testid="cc-submit">{addCard.isPending ? <Loader2 className="animate-spin" /> : null}{t('billing.saveCard')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddressCard({ source, email }: { source: BillingAddressForm; email: string }) {
  const t = useTranslations('settings');
  const err = useErrorText();
  const save = useSaver();
  const { saveAddress } = useBillingActions();
  const form = useSettingsForm<BillingAddressForm>(source, billingAddressSchema);
  const guard = useUnsavedGuard(form.dirty);
  const regionNames = React.useMemo(() => new Intl.DisplayNames([document.documentElement.lang || 'en'], { type: 'region' }), []);
  if (!form.values) return null;
  const v = form.values;
  const f = (k: keyof BillingAddressForm, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, className?: string) => (
    <Field label={label} htmlFor={`ba-${k}`} error={err(form.errors[k])} className={className}>
      <Input id={`ba-${k}`} value={String(v[k])} onChange={(e) => form.set(k, e.target.value as never)} aria-invalid={!!form.errors[k]} data-testid={`ba-${k}`} {...props} />
    </Field>
  );
  const onSave = async () => {
    const data = form.validate();
    if (!data) return;
    const r = await save(() => saveAddress.mutateAsync(data), { success: t('billing.addressSaved'), onFieldError: form.setFieldError });
    if (r) form.commit(data);
  };
  return (
    <SettingsCard title={t('billing.address')} description={t('billing.addressHint', { email })} testId="billing-address">
      <div className="grid gap-4 md:grid-cols-2">
        {f('name', t('billing.fullName'), { autoComplete: 'name' })}
        {f('company', t('billing.company'), { autoComplete: 'organization', placeholder: t('optional') })}
        {f('line1', t('billing.line1'), { autoComplete: 'address-line1' }, 'md:col-span-2')}
        {f('line2', t('billing.line2'), { autoComplete: 'address-line2', placeholder: t('optional') }, 'md:col-span-2')}
        {f('city', t('billing.city'), { autoComplete: 'address-level2' })}
        {f('postalCode', t('billing.postal'), { autoComplete: 'postal-code', dir: 'ltr', className: 'text-start' })}
        <Field label={t('billing.country')}>
          <Select ariaLabel={t('billing.country')} value={v.country} onValueChange={(c) => form.set('country', c as BillingAddressForm['country'])} options={COUNTRIES.map((c) => ({ value: c, label: regionNames.of(c) ?? c }))} />
        </Field>
      </div>
      <SaveBar dirty={form.dirty} saving={saveAddress.isPending} onSave={onSave} onDiscard={form.reset} testId="address-save" />
      {guard}
    </SettingsCard>
  );
}

export function BillingSection() {
  const canPay = usePaymentsLive();
  const t = useTranslations('settings');
  const sys = useSystemText();
  const locale = useLocale();
  const toastError = useToastError();
  const { data: me } = useMe();
  const { data: settings } = useSettings();
  const demo = useDemoCheckout();
  const billing = useBilling(demo); // demo cards/invoices only: on the real site this endpoint answers coming_soon
  const actions = useBillingActions();
  const subscribe = useSubscribe();
  const [planOpen, setPlanOpen] = React.useState(false);
  const [cardOpen, setCardOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [removeCard, setRemoveCard] = React.useState<PaymentMethod | null>(null);
  const openModal = useUi((s) => s.openModal);
  const qc = useQueryClient();
  const tr = useTranslations('settings.billing.real');
  const [realBusy, setRealBusy] = React.useState(false);
  const realCancel = async (cancel: boolean) => {
    setRealBusy(true);
    try {
      const r = await setPlanCancel(cancel);
      await qc.invalidateQueries({ queryKey: qk.me });
      toast.success(cancel ? tr('cancelDone', { date: fmtDate(r.periodEnd, locale) }) : tr('resumeDone'));
      setCancelOpen(false);
    } catch {
      toast.error(tr('actionError'));
    } finally {
      setRealBusy(false);
    }
  };

  if (!me || !settings) return <><SectionHeader title={t('nav.billing')} description={t('billing.subtitle')} /><SectionSkeleton /></>;
  const sub = me.subscription;
  const plan = me.plan;
  const free = plan.id === 'free';
  const price = sub.interval === 'yearly' ? plan.priceYearly : plan.priceMonthly;

  const downloadInvoice = (inv: Invoice) => {
    const blob = invoicePdf(inv, { billTo: settings.billing, email: me.user.email, statusLabel: inv.status.toUpperCase() });
    downloadBlob(blob, `VINOM-${inv.number}.pdf`);
    toast.success(t('billing.invoiceDownloaded', { number: inv.number }));
  };

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader title={t('nav.billing')} description={t('billing.subtitle')} />
      {!demo && <React.Suspense fallback={null}><CheckoutReturnNote /></React.Suspense>}

      <SettingsCard testId="billing-plan">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="t-caption text-text-muted">{t('billing.currentPlan')}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h2 className="t-display-m" data-testid="plan-name">{l10n(plan.name, locale)}</h2>
              {sub.internal && !demo ? <Badge variant="pro" data-testid="internal-badge">{t('billing.internalBadge')}</Badge> : sub.cancelAtPeriodEnd ? <Badge variant="warning">{t('billing.cancels', { date: fmtDate(sub.currentPeriodEnd, locale) })}</Badge> : <Badge variant="success">{t(`billing.status.${sub.status}`)}</Badge>}
            </div>
            <p className="mt-2 t-body text-text-muted">
              {sub.internal && !demo ? (
                <span data-testid="plan-internal">{t('billing.internal')}</span>
              ) : free ? t('billing.freeLine', { n: plan.trialCredits ?? plan.dailyFreeCredits ?? 0, days: plan.trialDays ?? 0 }) : sub.granted ? (
                <span data-testid="plan-granted">{t('billing.granted')} · {isOpenEnded(sub.currentPeriodEnd) ? t('billing.noEndDate') : t('billing.endsOn', { date: fmtDate(sub.currentPeriodEnd, locale) })}</span>
              ) : (
                <>
                  <span className="font-mono text-text" dir="ltr">{fmtMoney(price, locale)}</span>{t('billing.perMonth')} · {t(`billing.${sub.interval}`)} · {isOpenEnded(sub.currentPeriodEnd) ? t('billing.noEndDate') : sub.cancelAtPeriodEnd ? t('billing.endsOn', { date: fmtDate(sub.currentPeriodEnd, locale) }) : t('billing.renewsOn', { date: fmtDate(sub.currentPeriodEnd, locale) })}
                </>
              )}
            </p>
            {!free ? <p className="mt-1 inline-flex items-center gap-1 t-caption text-text-muted"><Credits value={plan.monthlyCredits.toLocaleString('en-US')} className="text-text" sparkClassName="text-ember-ink" /> {t('billing.perMonthCredits')}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {sub.internal && !demo ? null : free ? (!canPay ? null : (
              <Button variant="primary" onClick={() => (demo ? setPlanOpen(true) : openModal('upgrade'))} data-testid="change-plan">{t('billing.upgrade')}</Button>
            )) : (sub.granted || sub.internal) && !demo ? null /* an admin-given or internal plan: nothing to cancel in Stripe */ : (
              <>
                {demo ? <Button onClick={() => setPlanOpen(true)} data-testid="change-plan">{t('billing.changePlan')}</Button> : null}
                {sub.cancelAtPeriodEnd ? (
                  <Button variant="outline" disabled={actions.resume.isPending || realBusy} onClick={async () => { if (!demo) return realCancel(false); try { await actions.resume.mutateAsync(); toast.success(t('billing.resumed')); } catch (e) { toastError(e); } }} data-testid="resume-plan">{t('billing.resume')}</Button>
                ) : (
                  <Button variant="ghost" onClick={() => setCancelOpen(true)} data-testid="cancel-plan">{t('billing.cancelPlan')}</Button>
                )}
              </>
            )}
          </div>
        </div>
      </SettingsCard>

      {!demo ? (
        <>
          {!free && !sub.internal && <p className="t-caption text-text-muted">{tr('changeViaSupport')}</p>}
          <RealInvoicesCard />
          <RealDetailsCard />
        </>
      ) : (
      <>
      <SettingsCard title={t('billing.paymentMethods')} actions={<Button size="sm" variant="outline" onClick={() => setCardOpen(true)} data-testid="add-card"><Plus />{t('billing.addCard')}</Button>} testId="billing-cards">
        {billing.isLoading ? <div className="h-16" /> : (billing.data?.paymentMethods.length ?? 0) === 0 ? (
          <p className="t-body text-text-muted">{t('billing.noCards')}</p>
        ) : (
          <ul className="flex flex-col" data-testid="cards-list">
            {billing.data!.paymentMethods.map((pm) => (
              <li key={pm.id} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0" data-testid={`card-${pm.last4}`}>
                <span className="grid h-9 w-12 shrink-0 place-items-center rounded-sm border border-line bg-surface-2 text-[11px] font-bold uppercase text-text-muted">{pm.brand === 'mastercard' ? 'MC' : BRAND_LABEL[pm.brand]}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 t-label text-text">
                    <span dir="ltr">{BRAND_LABEL[pm.brand]} •••• {pm.last4}</span>
                    {pm.isDefault ? <Badge variant="outline">{t('billing.default')}</Badge> : null}
                  </div>
                  <p className="t-caption text-text-muted" dir="ltr">{t('billing.expires')} {String(pm.expMonth).padStart(2, '0')}/{String(pm.expYear).slice(-2)}</p>
                </div>
                <Menu>
                  <MenuTrigger asChild>
                    <Button size="icon-sm" variant="ghost" aria-label={t('billing.cardActions')} data-testid={`card-menu-${pm.last4}`}><MoreHorizontal /></Button>
                  </MenuTrigger>
                  <MenuContent>
                    <MenuItem disabled={pm.isDefault} onSelect={async () => { try { await actions.setDefault.mutateAsync(pm.id); toast.success(t('billing.defaultSet')); } catch (e) { toastError(e); } }}><Star />{t('billing.setDefault')}</MenuItem>
                    <MenuItem onSelect={() => setRemoveCard(pm)} className="text-danger"><Trash2 />{t('billing.removeCard')}</MenuItem>
                  </MenuContent>
                </Menu>
              </li>
            ))}
          </ul>
        )}
      </SettingsCard>

      <SettingsCard title={t('billing.invoices')} actions={me.user.demo ? <DemoTag label={t('demo')} /> : null} bodyClassName="px-0 md:px-0" testId="billing-invoices">
        {billing.isLoading ? <div className="h-24" /> : (billing.data?.invoices.length ?? 0) === 0 ? (
          <p className="px-4 t-body text-text-muted md:px-6">{t('billing.noInvoices')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-0 text-start t-body max-sm:block">
              <thead className="max-sm:hidden">
                <tr className="border-b border-line t-caption text-text-muted">
                  <th className="px-4 py-2 text-start font-medium md:ps-6">{t('billing.date')}</th>
                  <th className="px-2 py-2 text-start font-medium">{t('billing.number')}</th>
                  <th className="px-2 py-2 text-start font-medium">{t('billing.description')}</th>
                  <th className="px-2 py-2 text-end font-medium">{t('billing.amountCol')}</th>
                  <th className="px-2 py-2 text-start font-medium">{t('billing.statusCol')}</th>
                  <th className="px-4 py-2 md:pe-6"><span className="sr-only">{t('billing.download')}</span></th>
                </tr>
              </thead>
              <tbody className="max-sm:block">
                {billing.data!.invoices.map((inv) => (
                  <tr key={inv.id} className="border-b border-line last:border-b-0 max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:gap-x-3 max-sm:px-4 max-sm:py-3">
                    <td className="px-4 py-3 text-text-muted md:ps-6 max-sm:order-2 max-sm:p-0 max-sm:t-caption">{fmtDate(inv.createdAt, locale)}</td>
                    <td className="px-2 py-3 font-mono text-[13px] text-text-muted max-sm:hidden" dir="ltr">{inv.number}</td>
                    <td className="px-2 py-3 text-text max-sm:order-1 max-sm:p-0">{sys(inv.description)}</td>
                    <td className="px-2 py-3 text-end font-mono text-text max-sm:order-1 max-sm:row-start-1 max-sm:col-start-2 max-sm:p-0" dir="ltr">{fmtMoney(inv.amountUsd, locale)}</td>
                    <td className="px-2 py-3 max-sm:order-3 max-sm:p-0">
                      <Badge variant={inv.status === 'paid' ? 'success' : inv.status === 'refunded' ? 'warning' : inv.status === 'disputed' ? 'danger' : 'neutral'}>
                        {inv.status === 'paid' ? <Check className="size-3" /> : null}{t(`billing.invoiceStatus.${inv.status}`)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-end md:pe-6 max-sm:order-4 max-sm:col-start-2 max-sm:row-start-2 max-sm:row-span-2 max-sm:self-center max-sm:p-0">
                      <Button size="sm" variant="ghost" onClick={() => downloadInvoice(inv)} aria-label={`${t('billing.download')} ${inv.number}`} data-testid={`invoice-pdf-${inv.number}`}><Download />{t('billing.pdf')}</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SettingsCard>

      <AddressCard source={settings.billing} email={me.user.email} />
      </>
      )}

      <ChangePlanDialog open={planOpen} onOpenChange={setPlanOpen} />
      <AddCardDialog open={cardOpen} onOpenChange={setCardOpen} />
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={t('billing.cancelTitle')}
        description={t('billing.cancelBody', { date: fmtDate(sub.currentPeriodEnd, locale) })}
        confirmLabel={t('billing.cancelPlan')}
        cancelLabel={t('billing.keepPlan')}
        danger
        pending={subscribe.isPending || realBusy}
        onConfirm={async () => { if (!demo) return realCancel(true); try { await subscribe.mutateAsync({ planId: plan.id, interval: sub.interval, cancel: true }); toast.success(t('billing.canceled')); setCancelOpen(false); } catch (e) { toastError(e); } }}
      />
      <ConfirmDialog
        open={!!removeCard}
        onOpenChange={(v) => { if (!v) setRemoveCard(null); }}
        title={t('billing.removeCardTitle')}
        description={removeCard ? t('billing.removeCardBody', { card: `${BRAND_LABEL[removeCard.brand]} •••• ${removeCard.last4}` }) : ''}
        confirmLabel={t('billing.removeCard')}
        cancelLabel={t('cancel')}
        danger
        pending={actions.removeCard.isPending}
        onConfirm={async () => { if (!removeCard) return; try { await actions.removeCard.mutateAsync(removeCard.id); toast.success(t('billing.cardRemoved')); setRemoveCard(null); } catch (e) { toastError(e); } }}
      />
    </div>
  );
}

