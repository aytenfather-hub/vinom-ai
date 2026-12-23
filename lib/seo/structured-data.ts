import { plans } from '@/config/plans';
import { COMPANY } from '@/config/company';

/**
 * schema.org data for search engines and AI answers: what VINOM is and what it costs. Prices come from config/plans.ts
 * (the same source as the pricing page), so a search result can never show a price the site does not charge.
 */
export function softwareApplicationJsonLd(locale: string) {
  const ar = locale === 'ar';
  const prefix = ar ? '/ar' : '/en';
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    '@id': `${COMPANY.site}/#app`,
    name: 'VINOM AI',
    url: `${COMPANY.site}${prefix}`,
    inLanguage: ar ? 'ar' : 'en',
    applicationCategory: 'MultimediaApplication',
    operatingSystem: 'Web',
    description: ar
      ? 'استوديو بالذكاء الاصطناعي لصناعة الصور والفيديو والصوت، بالعربي والإنجليزي، والتكلفة بتظهر قبل كل توليد.'
      : 'An AI studio for images, video and sound, in Arabic and English, with the cost shown before every generation.',
    publisher: { '@id': `${COMPANY.site}/#organization` },
    offers: plans.map((p) => ({
      '@type': 'Offer',
      name: `VINOM ${p.name[ar ? 'ar' : 'en']}`,
      price: p.priceMonthly.toFixed(2),
      priceCurrency: 'USD',
      url: `${COMPANY.site}${prefix}/pricing`,
      availability: 'https://schema.org/InStock',
      description: p.tagline[ar ? 'ar' : 'en'],
      ...(p.priceMonthly > 0
        ? { priceSpecification: { '@type': 'UnitPriceSpecification', price: p.priceMonthly.toFixed(2), priceCurrency: 'USD', unitCode: 'MON', billingDuration: 'P1M', referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'MON' } } }
        : {}),
    })),
  };
}

/** For a <script type="application/ld+json">: no "</script>" can close it early. */
export const jsonLdHtml = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

/** The questions a page answers, word for word as shown on it (home and pricing FAQ). */
export function faqJsonLd(items: { q: string; a: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a.replace(/<[^>]+>/g, '') } })),
  };
}
