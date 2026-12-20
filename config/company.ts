/**
 * The company behind VINOM — one source for the footer line, legal pages, emails, invoices and JSON-LD.
 * Facts only as given by the owner. No VAT number exists: never print a VAT line.
 * Never add here: UTR, bank details, telephone.
 */
export const COMPANY = {
  brand: 'VINOM',
  legalName: 'Rival Shop Ltd',
  number: '16752484',
  jurisdiction: { en: 'England and Wales', ar: 'إنجلترا وويلز' },
  address: {
    lines: ['71-75 Shelton Street', 'Covent Garden', 'London', 'WC2H 9JQ'],
    country: { en: 'United Kingdom', ar: 'المملكة المتحدة' },
    countryCode: 'GB',
    street: '71-75 Shelton Street, Covent Garden',
    locality: 'London',
    postalCode: 'WC2H 9JQ',
  },
  site: 'https://vinomai.com',
  host: 'vinomai.com',
  /**
   * The only mailbox on vinomai.com that accepts mail (support@ bounces, checked 2026-12-20).
   * Support, privacy, abuse reports and legal notices all go here until the owner adds more.
   */
  email: {
    support: 'info@vinomai.com',
    privacy: 'info@vinomai.com',
    abuse: 'info@vinomai.com',
    legal: 'info@vinomai.com',
  },
  /** ICO registration: hidden until the owner confirms it is active. Flip `show` only on their word. */
  ico: { number: 'ZC004857', show: false },
} as const;

export type CompanyLocale = 'ar' | 'en';

/** The registration line, word for word as the owner wrote it. */
export const COMPANY_LINE: Record<CompanyLocale, string> = {
  ar: 'فينوم (VINOM) اسم تجاري لشركة Rival Shop Ltd، شركة مسجّلة في إنجلترا وويلز برقم 16752484. العنوان المسجّل: 71-75 Shelton Street, Covent Garden, London, WC2H 9JQ، المملكة المتحدة.',
  en: 'VINOM is a trading name of Rival Shop Ltd, a company registered in England and Wales (Company No. 16752484). Registered office: 71-75 Shelton Street, Covent Garden, London, WC2H 9JQ, United Kingdom.',
};

export const companyLine = (locale: string): string => COMPANY_LINE[locale === 'ar' ? 'ar' : 'en'];

/** One-line address for invoices and cards. */
export const COMPANY_ADDRESS_ONE_LINE = '71-75 Shelton Street, Covent Garden, London, WC2H 9JQ, United Kingdom';

/** Where each legal document lives. */
export const LEGAL_PATHS = {
  terms: '/legal/terms',
  acceptableUse: '/legal/acceptable-use',
  privacy: '/legal/privacy',
  cookies: '/legal/cookies',
  about: '/contact',
} as const;

/** schema.org Organization for search engines (rendered on every page). */
export function organizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${COMPANY.site}/#organization`,
    name: COMPANY.brand,
    alternateName: 'VINOM AI',
    legalName: COMPANY.legalName,
    url: COMPANY.site,
    logo: `${COMPANY.site}/brand/vinom-mark-1024.png`,
    email: COMPANY.email.support,
    identifier: { '@type': 'PropertyValue', propertyID: 'Companies House', value: COMPANY.number },
    address: {
      '@type': 'PostalAddress',
      streetAddress: COMPANY.address.street,
      addressLocality: COMPANY.address.locality,
      postalCode: COMPANY.address.postalCode,
      addressCountry: COMPANY.address.countryCode,
    },
    contactPoint: [{ '@type': 'ContactPoint', contactType: 'customer support', email: COMPANY.email.support, availableLanguage: ['English', 'Arabic'] }],
  };
}
