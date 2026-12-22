import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CheckCircle2, XCircle } from 'lucide-react';
import { createServiceClient } from '@/lib/supabase/admin';
import { COMPANY } from '@/config/company';
import { CompanyLine } from '@/components/company/company-line';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'legal.verify' });
  return { title: t('metaTitle'), robots: { index: false, follow: false } };
}

type Row = { kind: string; number: string; issued_at: string; currency: string; total_minor: number; original_number: string | null; livemode: boolean };

async function lookup(token: string): Promise<Row | null> {
  if (!/^[0-9a-f]{36}$/.test(token)) return null;
  try {
    const { data } = await createServiceClient().rpc('verify_billing_document', { p_token: token });
    return ((data as Row[] | null) ?? [])[0] ?? null;
  } catch {
    return null;
  }
}

/** Public check for the QR on every invoice: says whether the document is ours. Shows no personal data. */
export default async function Page({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('legal.verify');
  const row = await lookup(token);
  const fmtDate = (d: string) => new Intl.DateTimeFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { dateStyle: 'long', timeZone: 'Europe/London' }).format(new Date(d));
  const fmtMoney = (m: number, c: string) => new Intl.NumberFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { style: 'currency', currency: c }).format(m / 100);
  return (
    <main className="container-page flex min-h-[70vh] flex-col items-center justify-center py-16">
      <div className="w-full max-w-lg rounded-3xl border border-line bg-surface-1 p-8 shadow-xl" data-testid="verify-card">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ember">{t('eyebrow')}</p>
        <h1 className="mt-2 font-display text-2xl">{t('title')}</h1>
        {row ? (
          <>
            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4" data-testid="verify-valid">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-500" aria-hidden />
              <div>
                <p className="font-semibold">{t('validTitle')}</p>
                <p className="mt-1 text-sm text-text-muted">{t('validBody')}</p>
              </div>
            </div>
            {!row.livemode && <p className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm font-medium">{t('testBadge')}</p>}
            <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
              <dt className="text-text-muted">{t(`kind.${row.kind === 'credit_note' ? 'credit_note' : 'invoice'}`)}</dt>
              <dd dir="ltr" className="text-end font-mono">{row.number}</dd>
              <dt className="text-text-muted">{t('issued')}</dt>
              <dd className="text-end">{fmtDate(row.issued_at)}</dd>
              <dt className="text-text-muted">{t('total')}</dt>
              <dd dir="ltr" className="text-end font-semibold">{fmtMoney(row.total_minor, row.currency)}</dd>
              {row.original_number && (
                <>
                  <dt className="text-text-muted">{t('original')}</dt>
                  <dd dir="ltr" className="text-end font-mono">{row.original_number}</dd>
                </>
              )}
            </dl>
          </>
        ) : (
          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 p-4" data-testid="verify-invalid">
            <XCircle className="mt-0.5 size-5 shrink-0 text-red-500" aria-hidden />
            <div>
              <p className="font-semibold">{t('invalidTitle')}</p>
              <p className="mt-1 text-sm text-text-muted">
                {t('invalidBody')} <a className="underline" href={`mailto:${COMPANY.email.support}`}>{COMPANY.email.support}</a>
              </p>
            </div>
          </div>
        )}
        <p className="mt-6 text-xs text-text-muted">{t('privacy')}</p>
        <CompanyLine locale={locale === 'ar' ? 'ar' : 'en'} className="mt-4 border-t border-line pt-4 text-xs" />
      </div>
    </main>
  );
}
