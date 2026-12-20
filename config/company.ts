/** The company behind VINOM, as registered at Companies House. One place for the footer line and the contact page. */
export const COMPANY = {
  legalName: 'Rival Shop Ltd',
  number: '16752484',
  email: 'info@vinomai.com',
  office: '71-75 Shelton Street, Covent Garden, London, WC2H 9JQ',
  country: { en: 'United Kingdom', ar: 'المملكة المتحدة' },
  jurisdiction: { en: 'England and Wales', ar: 'إنجلترا وويلز' },
} as const;

export const COMPANY_LINE = {
  en: `VINOM is a trading name of ${COMPANY.legalName}, a company registered in England and Wales (Company No. ${COMPANY.number}). Registered office: ${COMPANY.office}, ${COMPANY.country.en}.`,
  ar: `فينوم (VINOM) اسم تجاري لشركة ${COMPANY.legalName}، شركة مسجّلة في إنجلترا وويلز برقم ${COMPANY.number}. العنوان المسجّل: ${COMPANY.office}، ${COMPANY.country.ar}.`,
} as const;
