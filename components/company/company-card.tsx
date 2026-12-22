import { getLocale, getTranslations } from 'next-intl/server';
import { Building2 } from 'lucide-react';
import { COMPANY, REGISTERED_OFFICE_LINES } from '@/config/company';

/** The company behind VINOM, as registered. No VAT, UTR, bank or phone details (by design). */
export async function CompanyCard({ className }: { className?: string }) {
  const t = await getTranslations('legal.company');
  const locale = await getLocale();
  const L = locale === 'ar' ? 'ar' : 'en';
  const rows: [string, React.ReactNode][] = [
    [t('legalName'), <span key="n" dir="ltr" lang="en" translate="no">{COMPANY.legalName}</span>],
    [t('tradingName'), <span key="b" dir="ltr">VINOM · VINOM AI</span>],
    [t('number'), <span key="c" dir="ltr" className="font-mono">{COMPANY.number}</span>],
    [t('registered'), COMPANY.jurisdiction[L]],
    ...(COMPANY.address ? [[t('office'), L === 'ar' ? <span key="a"><bdi dir="ltr" lang="en" translate="no">{REGISTERED_OFFICE_LINES}</bdi>، {COMPANY.addressParts.country.ar}</span> : <span key="a">{COMPANY.address}</span>] as [string, React.ReactNode]] : []),
    [t('email'), <a key="e" href={`mailto:${COMPANY.email.support}`} dir="ltr" className="font-semibold text-text underline underline-offset-4">{COMPANY.email.support}</a>],
    [t('website'), <a key="w" href={COMPANY.site} dir="ltr" className="font-semibold text-text underline underline-offset-4">{COMPANY.host}</a>],
  ];
  if (COMPANY.ico.show) rows.push([t('ico'), <span key="i" dir="ltr" className="font-mono">{COMPANY.ico.number}</span>]);
  return (
    <section aria-labelledby="company-card-h" className={className} data-testid="company-card">
      <div className="rounded-lg border border-line bg-surface-1 p-5 md:p-6">
        <h2 id="company-card-h" className="flex items-center gap-2 t-label text-text"><Building2 className="size-4 text-ember-ink" aria-hidden />{t('title')}</h2>
        <p className="mt-1 t-body text-text-muted">{t('intro')}</p>
        <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-[180px_minmax(0,1fr)]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="t-caption font-semibold text-text-muted">{k}</dt>
              <dd className="t-body text-text">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
