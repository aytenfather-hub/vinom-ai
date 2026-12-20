import { Building2 } from 'lucide-react';
import { COMPANY } from '@/config/company';

const T = {
  en: { title: 'Company details', legal: 'Legal name', trading: 'Trading name', number: 'Company number', registered: 'Registered in', office: 'Registered office', email: 'Email' },
  ar: { title: 'بيانات الشركة', legal: 'الاسم القانوني', trading: 'الاسم التجاري', number: 'رقم الشركة', registered: 'مكان التسجيل', office: 'العنوان المسجّل', email: 'البريد الإلكتروني' },
} as const;

/** Company details on the contact page: the same facts as the footer line, plus info@. */
export function CompanyDetails({ locale }: { locale: string }) {
  const L = locale === 'ar' ? 'ar' : 'en';
  const t = T[L];
  const rows: [string, React.ReactNode][] = [
    [t.legal, <bdi key="n" dir="ltr">{COMPANY.legalName}</bdi>],
    [t.trading, <bdi key="t" dir="ltr">VINOM · VINOM AI</bdi>],
    [t.number, <bdi key="c" dir="ltr" className="font-mono">{COMPANY.number}</bdi>],
    [t.registered, COMPANY.jurisdiction[L]],
    [t.office, L === 'ar' ? <span key="o"><bdi dir="ltr">{COMPANY.office}</bdi>، {COMPANY.country.ar}</span> : <span key="o">{COMPANY.office}, {COMPANY.country.en}</span>],
    [t.email, <a key="e" href={`mailto:${COMPANY.email}`} dir="ltr" className="font-semibold text-text underline underline-offset-4">{COMPANY.email}</a>],
  ];
  return (
    <section data-testid="company-details" aria-labelledby="company-details-h" className="mt-2 rounded-md border border-line bg-surface-1 p-4">
      <h2 id="company-details-h" className="flex items-center gap-2 t-label text-text"><Building2 className="size-4 text-text-muted" aria-hidden />{t.title}</h2>
      <dl className="mt-3 flex flex-col gap-2">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="t-caption font-semibold text-text-muted">{k}</dt>
            <dd className="t-body text-text">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
