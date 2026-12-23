import { LEGAL_VERSION, LEGAL_VERSIONS } from '@/lib/content/legal-version.generated';
import registeredOffice from './registered-office.json';

/**
 * The registered office, one line, exactly as Companies House shows it. ONE value for the whole site
 * (config/registered-office.json, also read by the legal-text build). Empty until the owner gives the new address:
 * every place that shows it (footer line, legal pages, About/Contact, order records, emails, JSON-LD) hides it.
 */
const RO = registeredOffice;
/** Street lines without the country ('71-75 Shelton Street, Covent Garden, London, WC2H 9JQ'); '' when there is none. */
export const REGISTERED_OFFICE_LINES: string = RO.street.trim() ? [RO.street, RO.area, RO.city, RO.postcode].map((x) => x.trim()).filter(Boolean).join(', ') : '';
/** The full one-line address in English, as on the Companies House register; '' when there is none. */
export const REGISTERED_OFFICE: string = REGISTERED_OFFICE_LINES ? `${REGISTERED_OFFICE_LINES}, ${RO.country.en}` : '';

/**
 * The company behind VINOM — one source for the footer line, legal pages, emails, invoices and JSON-LD.
 * Facts only as given by the owner. No VAT number exists: never print a VAT line. Tax is calculated and collected by
 * Stripe as merchant of record (Stripe Managed Payments) and shown on Stripe's receipt, never by us.
 * Never add here: UTR, bank details, telephone.
 */
export const COMPANY = {
  brand: 'VINOM',
  legalName: 'Rival Shop Ltd',
  number: '16752484',
  jurisdiction: { en: 'England and Wales', ar: 'إنجلترا وويلز' },
  /** see REGISTERED_OFFICE: '' hides it everywhere */
  address: REGISTERED_OFFICE,
  addressParts: { street: RO.street, area: RO.area, city: RO.city, postcode: RO.postcode, country: RO.country },
  countryCode: RO.countryCode,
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

/** The registration line in the owner's format ("Rival Shop Ltd, trading as VINOM AI", matching Stripe and Link); the registered office sentence only when there is one. */
export const COMPANY_LINE: Record<CompanyLocale, string> = {
  ar: `Rival Shop Ltd، تعمل تحت الاسم التجاري VINOM AI، شركة مسجّلة في إنجلترا وويلز برقم 16752484.${REGISTERED_OFFICE_LINES ? ` العنوان المسجّل: ${REGISTERED_OFFICE_LINES}، ${RO.country.ar}.` : ''}`,
  en: `Rival Shop Ltd, trading as VINOM AI, a company registered in England and Wales (Company No. 16752484).${REGISTERED_OFFICE ? ` Registered office: ${REGISTERED_OFFICE}.` : ''}`,
};

export const companyLine = (locale: string): string => COMPANY_LINE[locale === 'ar' ? 'ar' : 'en'];

/** One-line address for order records and cards ('' while there is none). */
export const COMPANY_ADDRESS_ONE_LINE = REGISTERED_OFFICE;

/** Where each legal document lives. */
export const LEGAL_PATHS = {
  terms: '/legal/terms',
  acceptableUse: '/legal/acceptable-use',
  privacy: '/legal/privacy',
  cookies: '/legal/cookies',
  refunds: '/legal/refunds',
  about: '/contact',
} as const;

/**
 * Version of the legal texts in force: their "Last updated" date (content/legal/fills.mjs). Store it with every signup
 * and order (terms_version). Every change to the texts is a new version; old ones stay public at their own URL.
 */
export const TERMS_VERSION: string = LEGAL_VERSION;

/** Every published version of the legal texts, newest first, with the documents each one contains. */
export const LEGAL_VERSION_LIST = LEGAL_VERSIONS;

/** Is this a version we published (and can show)? */
export const isLegalVersion = (version: string): boolean => LEGAL_VERSIONS.some((v) => v.version === version);

/** The day a version went live (YYYY-MM-DD), as shown on the pages: never the id's own date when that was wrong. */
export const legalDateOf = (version: string): string => LEGAL_VERSIONS.find((v) => v.version === version)?.date ?? version.slice(0, 10);

/** Path (no language prefix) of a legal document as it was in a given version: '/legal/terms/v/2026-12-20'. */
export const legalVersionPath = (doc: string, version: string): string => `/legal/${doc}/v/${version}`;

/**
 * Absolute link to the Terms exactly as they were in `version` (for order emails, receipts and dispute evidence):
 * termsUrlFor('2026-12-20', 'ar') → 'https://vinomai.com/ar/legal/terms/v/2026-12-20'. An unknown version falls back
 * to the current one, so a link is never broken.
 */
export function termsUrlFor(version: string | null | undefined, locale?: string | null): string {
  return legalUrlFor('terms', version, locale);
}

/** Same as termsUrlFor, for any legal document ('terms', 'refunds', 'privacy', 'acceptable-use', 'cookies'). */
export function legalUrlFor(doc: string, version: string | null | undefined, locale?: string | null): string {
  const v = version && isLegalVersion(version) ? version : LEGAL_VERSION;
  return `${COMPANY.site}/${locale === 'ar' ? 'ar' : 'en'}${legalVersionPath(doc, v)}`;
}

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
    ...(REGISTERED_OFFICE
      ? { address: { '@type': 'PostalAddress', streetAddress: `${RO.street}, ${RO.area}`, addressLocality: RO.city, postalCode: RO.postcode, addressCountry: RO.countryCode } }
      : {}),
    contactPoint: [{ '@type': 'ContactPoint', contactType: 'customer support', email: COMPANY.email.support, availableLanguage: ['English', 'Arabic'] }],
  };
}
