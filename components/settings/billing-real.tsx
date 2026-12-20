'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { CheckCircle2, FileText, Lock } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field, Input } from '@/components/ui/input';
import { SettingsCard } from './kit';
import { qk } from '@/lib/api/hooks';

type Doc = { id: string; kind: 'invoice' | 'credit_note'; number: string; issued_at: string; currency: string; total_minor: number; livemode: boolean; receipt_url?: string | null };
type Profile = { fullName: string; country: string; companyName: string; companyAddress: string };

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(String(r.status));
  return r.json() as Promise<T>;
}

/** After Stripe sends the buyer back: a clear "received" note (the webhook adds credits and the invoice). */
export function CheckoutReturnNote() {
  const t = useTranslations('settings.billing.real');
  const sp = useSearchParams();
  const qc = useQueryClient();
  const state = sp.get('checkout');
  React.useEffect(() => {
    if (state !== 'success') return;
    // the webhook usually lands within seconds: refresh balance, plan and invoices a few times
    const ids = [2000, 6000, 15000].map((ms) => setTimeout(() => { qc.invalidateQueries({ queryKey: qk.me }); qc.invalidateQueries({ queryKey: ['billing-docs'] }); }, ms));
    return () => ids.forEach(clearTimeout);
  }, [state, qc]);
  if (state === 'success')
    return (
      <div role="status" className="flex items-start gap-3 rounded-lg border border-success/40 bg-success/10 p-4" data-testid="checkout-success">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
        <div><p className="t-label text-text">{t('successTitle')}</p><p className="t-caption text-text-muted">{t('successBody')}</p></div>
      </div>
    );
  if (state === 'cancelled') return <p role="status" className="rounded-lg border border-line bg-surface-2 p-3 t-caption text-text-muted">{t('cancelledNote')}</p>;
  return null;
}

export function RealInvoicesCard() {
  const t = useTranslations('settings.billing.real');
  const locale = useLocale();
  const docs = useQuery({ queryKey: ['billing-docs'], queryFn: () => getJson<{ documents: Doc[] }>('/api/billing/documents') });
  const fmtDate = (d: string) => new Intl.DateTimeFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { dateStyle: 'medium' }).format(new Date(d));
  const fmtAmt = (m: number, c: string) => new Intl.NumberFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { style: 'currency', currency: c }).format(m / 100);
  const list = docs.data?.documents ?? [];
  return (
    <SettingsCard id="invoices" title={t('invoicesTitle')} bodyClassName="px-0 md:px-0" testId="billing-documents">
      <p className="px-4 pb-3 t-caption text-text-muted md:px-6" data-testid="billing-mor-note">{t('morNote')}</p>
      {docs.isLoading ? <div className="h-24" /> : list.length === 0 ? (
        <p className="px-4 t-body text-text-muted md:px-6">{t('noDocs')}</p>
      ) : (
        <ul className="flex flex-col">
          {list.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-3 first:border-t-0 md:px-6" data-testid={`doc-${d.number}`}>
              <FileText className="size-4 shrink-0 text-text-muted" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 t-label text-text">
                  <span>{d.kind === 'credit_note' ? t('kindCredit') : t('kindInvoice')}</span>
                  <span className="font-mono text-[13px] text-text-muted" dir="ltr">{d.number}</span>
                  {!d.livemode && <Badge variant="warning">{t('test')}</Badge>}
                </p>
                <p className="t-caption text-text-muted">{fmtDate(d.issued_at)}</p>
              </div>
              <span className="font-mono text-text" dir="ltr">{d.kind === 'credit_note' ? '−' : ''}{fmtAmt(d.total_minor, d.currency)}</span>
              {d.receipt_url && /^https:\/\//.test(d.receipt_url) ? (
                <Button asChild size="sm" variant="ghost">
                  <a href={d.receipt_url} target="_blank" rel="noopener noreferrer" data-testid={`doc-receipt-${d.number}`}>{t('receipt')}</a>
                </Button>
              ) : null}
              <Button asChild size="sm" variant="ghost">
                <a href={`/api/billing/documents/${d.id}/pdf`} target="_blank" rel="noopener" data-testid={`doc-pdf-${d.number}`}>{t('open')}</a>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </SettingsCard>
  );
}

export function RealDetailsCard() {
  const t = useTranslations('settings.billing.real');
  const q = useQuery({ queryKey: ['billing-profile'], queryFn: () => getJson<{ profile: Profile }>('/api/billing/profile') });
  const [v, setV] = React.useState<Profile | null>(null);
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => { if (q.data && !v) setV(q.data.profile); }, [q.data, v]);
  if (!v) return <SettingsCard title={t('detailsTitle')}><div className="h-24" /></SettingsCard>;
  const set = (k: keyof Profile, x: string) => setV({ ...v, [k]: x });
  const save = async () => {
    setSaving(true);
    try {
      const r = await fetch('/api/billing/profile', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(v) });
      if (!r.ok) throw new Error();
      toast.success(t('saved'));
    } catch {
      toast.error(t('saveError'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <SettingsCard title={t('detailsTitle')} description={t('detailsHint')} testId="billing-details">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t('fullName')} htmlFor="bp-name"><Input id="bp-name" autoComplete="name" maxLength={120} value={v.fullName} onChange={(e) => set('fullName', e.target.value)} /></Field>
        <Field label={t('country')} htmlFor="bp-country"><Input id="bp-country" autoComplete="country" maxLength={2} dir="ltr" className="text-start uppercase" value={v.country} onChange={(e) => set('country', e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} /></Field>
        <Field label={t('companyName')} htmlFor="bp-company"><Input id="bp-company" autoComplete="organization" maxLength={160} placeholder={t('optional')} value={v.companyName} onChange={(e) => set('companyName', e.target.value)} /></Field>
        <Field label={t('companyAddress')} htmlFor="bp-address"><Input id="bp-address" autoComplete="street-address" maxLength={500} placeholder={t('optional')} value={v.companyAddress} onChange={(e) => set('companyAddress', e.target.value)} /></Field>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 t-caption text-text-muted"><Lock className="size-3.5" aria-hidden />{t('cardsNote')}</p>
        <Button variant="primary" onClick={save} disabled={saving} data-testid="billing-details-save">{t('save')}</Button>
      </div>
    </SettingsCard>
  );
}

/** Real cancel / keep: one click (plus the confirm dialog), effective at the end of the paid period. */
export async function setPlanCancel(cancel: boolean): Promise<{ periodEnd: string }> {
  const r = await fetch('/api/billing/subscription', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cancel }) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}
