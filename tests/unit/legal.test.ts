import { describe, expect, it } from 'vitest';
import { LEGAL_PENDING, LEGAL_TEXTS } from '@/lib/content/legal-texts.generated';
import { parseInline, parseLegal, plain } from '@/lib/legal/markdown';
import { COMPANY, COMPANY_LINE, organizationJsonLd } from '@/config/company';
import { parseConsent, serializeConsent, CONSENT_MAX_AGE } from '@/components/consent/consent-store';

const DOCS = ['terms', 'acceptable-use', 'privacy', 'cookies'] as const;

describe('legal texts', () => {
  it('every [[placeholder]] is filled except the ones waiting for the owner', () => {
    for (const l of ['en', 'ar'] as const) for (const d of DOCS) {
      const left = LEGAL_TEXTS[l][d].match(/\[\[[^\]]*\]\]/g) ?? [];
      for (const tok of left) expect(LEGAL_PENDING as readonly string[]).toContain(tok);
    }
  });
  it('no VAT number, UTR, bank details or phone of ours; ICO line hidden', () => {
    for (const l of ['en', 'ar'] as const) for (const d of DOCS) {
      const t = LEGAL_TEXTS[l][d];
      expect(t).not.toMatch(/ZC004857/);
      expect(t).not.toMatch(/UTR|sort code|IBAN/i);
      expect(t).not.toMatch(/support@vinomai\.com/);
    }
  });
  it('English and Arabic have the same sections and clause numbers', () => {
    for (const d of DOCS) {
      const en = parseLegal(LEGAL_TEXTS.en[d]); const ar = parseLegal(LEGAL_TEXTS.ar[d]);
      expect(ar.sections.map((s) => s.id)).toEqual(en.sections.map((s) => s.id));
      const ids = (p: typeof en) => p.sections.flatMap((s) => s.blocks).flatMap((b) => (b.t === 'p' && b.id ? [b.id] : []));
      expect(ids(ar)).toEqual(ids(en));
      expect(en.updated).toBe('20 December 2026');
    }
    expect(parseLegal(LEGAL_TEXTS.en.terms).sections).toHaveLength(21);
  });
  it('cookie table lists the audited keys and the consent cookie', () => {
    for (const l of ['en', 'ar'] as const) {
      const t = LEGAL_TEXTS[l].cookies;
      for (const k of ['vinom_consent', 'VINOM_LOCALE', 'vinom_theme', 'vinom_did', 'sb-jbtlawklmzmdbatrnxlw-auth-token', 'vinom.auth-epoch', 'vinom-media-v1']) expect(t).toContain(k);
      expect(t).not.toContain('NEXT_LOCALE');
    }
  });
  it('inline reader: bold, links, code, e-mail, pending', () => {
    const n = parseInline('Read **our [Terms](/legal/terms)**, set `x`, write info@vinomai.com [[CONFIRM]].');
    expect(n.map((x) => x.t)).toEqual(['text', 'b', 'text', 'code', 'text', 'mail', 'text', 'pending', 'text']);
    expect(plain(n)).toContain('our Terms');
  });
});

describe('company identity', () => {
  it('footer line is word for word', () => {
    expect(COMPANY_LINE.en).toBe('VINOM is a trading name of Rival Shop Ltd, a company registered in England and Wales (Company No. 16752484). Registered office: 71-75 Shelton Street, Covent Garden, London, WC2H 9JQ, United Kingdom.');
    expect(COMPANY_LINE.ar).toBe('فينوم (VINOM) اسم تجاري لشركة Rival Shop Ltd، شركة مسجّلة في إنجلترا وويلز برقم 16752484. العنوان المسجّل: 71-75 Shelton Street, Covent Garden, London, WC2H 9JQ، المملكة المتحدة.');
    expect(COMPANY.ico.show).toBe(false);
  });
  it('JSON-LD Organization', () => {
    const o = organizationJsonLd();
    expect(o).toMatchObject({ '@type': 'Organization', name: 'VINOM', legalName: 'Rival Shop Ltd', url: 'https://vinomai.com' });
    expect(o.address).toMatchObject({ postalCode: 'WC2H 9JQ', addressCountry: 'GB' });
    expect(JSON.stringify(o)).not.toMatch(/vat|telephone/i);
  });
});

describe('cookie consent', () => {
  it('round-trips and defaults to no analytics', () => {
    const now = Date.now();
    expect(parseConsent(serializeConsent({ analytics: false }, now))).toEqual({ analytics: false, at: Math.floor(now / 1000) });
    expect(parseConsent(serializeConsent({ analytics: true }, now))?.analytics).toBe(true);
    expect(parseConsent(undefined)).toBeNull();
    expect(parseConsent('yes')).toBeNull();
  });
  it('asks again after 6 months', () => {
    const old = Date.now() - (CONSENT_MAX_AGE + 60) * 1000;
    expect(parseConsent(serializeConsent({ analytics: true }, old))).toBeNull();
  });
});
