import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createTranslator } from 'next-intl';
import { LEGAL_PENDING, LEGAL_TEXTS, LEGAL_UPDATED } from '@/lib/content/legal-texts.generated';
import { LEGAL_ARCHIVE } from '@/lib/content/legal-archive.generated';
import { LEGAL_VERSION, LEGAL_VERSIONS } from '@/lib/content/legal-version.generated';
import { parseInline, parseLegal, plain } from '@/lib/legal/markdown';
import { publicPages } from '@/lib/seo/public-pages';
import { COMPANY, COMPANY_LINE, REGISTERED_OFFICE, LEGAL_PATHS, TERMS_VERSION, isLegalVersion, legalUrlFor, legalVersionPath, organizationJsonLd, termsUrlFor } from '@/config/company';
import { footerNav } from '@/config/nav';
import { parseConsent, serializeConsent, CONSENT_MAX_AGE } from '@/components/consent/consent-store';

// Render the real legal page (a server component) with the real messages: next-intl's server API and the
// locale-aware Link are replaced by plain equivalents.
const intl = vi.hoisted(() => ({ locale: 'en' }));
const messagesFor = (locale: string) => ({
  legal: JSON.parse(fs.readFileSync(path.resolve(`messages/${locale}/legal.json`), 'utf8')),
  nav: JSON.parse(fs.readFileSync(path.resolve(`messages/${locale}/nav.json`), 'utf8')),
});
vi.mock('next-intl/server', () => ({
  getLocale: async () => intl.locale,
  getTranslations: async (ns?: string) => createTranslator({ locale: intl.locale, messages: messagesFor(intl.locale), namespace: ns as never }),
}));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, locale, children, ...rest }: { href: string; locale?: string; children?: ReactNode }) =>
    createElement('a', { ...rest, href: `/${locale ?? intl.locale}${href}` }, children),
}));
const { LegalPage, LEGAL_DOCS, pinLinksToVersion } = await import('@/components/legal/legal-page');

async function render(locale: 'en' | 'ar', doc: (typeof LEGAL_DOCS)[number], source?: { version: string; md: string }) {
  intl.locale = locale;
  return renderToStaticMarkup((await LegalPage({ doc, source })) as ReactElement);
}

const DOCS = ['terms', 'acceptable-use', 'privacy', 'cookies', 'refunds'] as const;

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
      expect(en.updated).toBe('24 December 2026');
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

describe('Stripe as merchant of record (no VAT statements of ours)', () => {
  it('nothing says we are not VAT-registered or that no VAT is charged, in the texts or the UI messages', () => {
    const bad = /not (be )?registered for VAT|no VAT is charged|not VAT[- ]registered|غير مسجّلين لأغراض ضريبة|لا نفرض أي ضريبة/i;
    for (const l of ['en', 'ar'] as const) {
      for (const d of DOCS) expect(LEGAL_TEXTS[l][d]).not.toMatch(bad);
      for (const v of Object.keys(LEGAL_ARCHIVE)) for (const d of Object.keys(LEGAL_ARCHIVE[v][l])) expect(LEGAL_ARCHIVE[v][l][d]).not.toMatch(bad);
      for (const f of fs.readdirSync(path.resolve('messages', l))) expect(fs.readFileSync(path.resolve('messages', l, f), 'utf8'), `${l}/${f}`).not.toMatch(bad);
      for (const d of DOCS) expect(fs.readFileSync(path.resolve('content/legal', l, `${d}.md`), 'utf8')).not.toMatch(bad);
    }
  });
  it('Terms 1.3, 6.1, 6.2 and 6.8: tax-inclusive prices, Link / Lemon Squeezy LLC as merchant of record, the order record', () => {
    const en = LEGAL_TEXTS.en.terms;
    expect(en).toContain('1.3 Our prices include any applicable taxes (such as VAT or GST): the price shown on our site is the price you pay.');
    expect(en).toMatch(/6\.1 \*\*Prices\.\*\*.*include any applicable taxes/);
    expect(en).toMatch(/6\.2 \*\*Payment processing and merchant of record\.\*\*.*sold to you by \*\*Link \/ Lemon Squeezy LLC\*\*, a Stripe company, which acts as the merchant of record/);
    expect(en).toMatch(/6\.8 \*\*Order records and receipts\.\*\*.*not a tax invoice/);
    expect(en).not.toMatch(/may be added at checkout/);
    expect(LEGAL_TEXTS.ar.terms).toContain('1.3 أسعارنا شاملة الضرائب المطبّقة');
    expect(LEGAL_TEXTS.ar.terms).toMatch(/6\.2 \*\*معالجة المدفوعات والبائع الرسمي\.\*\*.*Link \/ Lemon Squeezy LLC/);
    for (const l of ['en', 'ar'] as const) expect(LEGAL_TEXTS[l].refunds).toContain('Link / Lemon Squeezy LLC');
    expect(LEGAL_TEXTS.en.privacy).toMatch(/Link \/ Lemon Squeezy LLC acts as an independent controller of payment and tax data/);
  });
});

describe('refund policy', () => {
  it('has the owner\'s rules, in both languages, with the same clauses', () => {
    const en = LEGAL_TEXTS.en.refunds;
    for (const s of ['14 days', 'first subscription', 'not refundable', 'Business Users', 'returned to your Account automatically', 'Lemon Squeezy LLC** (a Stripe company) **may also issue refunds', 'without you being at fault', 'except as required by law', 'Consumer Rights Act 2015', 'stops the next renewal']) expect(en).toContain(s);
    const p = parseLegal(en);
    expect(p.title).toBe('Refund Policy');
    expect(p.sections).toHaveLength(10);
    expect(parseLegal(LEGAL_TEXTS.ar.refunds).title).toBe('سياسة الاسترداد');
  });
  it('Terms 7 and 8 link to it, and it is in LEGAL_PATHS, the footer and the sitemap', () => {
    for (const l of ['en', 'ar'] as const) expect(LEGAL_TEXTS[l].terms).toContain('](/legal/refunds)');
    expect(LEGAL_PATHS.refunds).toBe('/legal/refunds');
    expect(footerNav.legal.map((x) => x.href)).toContain('/legal/refunds');
    // the sitemap (and llms.txt) are built from lib/seo/public-pages
    expect(publicPages().map((p) => p.path)).toContain('/legal/refunds');
    expect(LEGAL_DOCS).toContain('refunds');
  });
  it('renders in English and Arabic (TOC, anchors, last updated, version list)', async () => {
    const en = await render('en', 'refunds');
    expect(en).toContain('data-testid="legal-refunds"');
    expect(en).toContain('<h1 class="t-display-l">Refund Policy</h1>');
    expect(en).toContain('id="s2"');
    expect(en).toContain('id="c2-3"');
    expect(en).toContain('24 December 2026');
    expect(en).toContain('data-testid="legal-versions"');
    expect(en).toContain(`href="/en/legal/refunds/v/${LEGAL_VERSION}"`);
    expect(en).toContain('href="/ar/legal/refunds"');
    expect(en).not.toContain('data-testid="legal-archived"');
    const ar = await render('ar', 'refunds');
    expect(ar).toContain('سياسة الاسترداد');
    expect(ar).toContain('id="c2-3"');
    expect(ar).toContain(`href="/ar/legal/refunds/v/${LEGAL_VERSION}"`);
    expect(ar).toContain('href="/en/legal/refunds"');
  });
});

describe('versioned legal texts', () => {
  it('the version id is the Last updated date, and the current version is stored', () => {
    expect(LEGAL_VERSION).toBe(LEGAL_UPDATED);
    expect(TERMS_VERSION).toBe(LEGAL_UPDATED);
    expect(LEGAL_VERSIONS[0].version).toBe(LEGAL_VERSION);
    expect([...LEGAL_VERSIONS[0].docs].sort()).toEqual([...DOCS].sort());
    expect(isLegalVersion(LEGAL_VERSION)).toBe(true);
    expect(isLegalVersion('1999-01-01')).toBe(false);
  });
  it('the archived copy of the current version equals the current text, on disk and in the archive', () => {
    for (const l of ['en', 'ar'] as const) for (const d of DOCS) {
      expect(LEGAL_ARCHIVE[LEGAL_VERSION][l][d]).toBe(LEGAL_TEXTS[l][d]);
      expect(fs.readFileSync(path.resolve('content/legal/versions', LEGAL_VERSION, l, `${d}.md`), 'utf8')).toBe(LEGAL_TEXTS[l][d]);
    }
  });
  it('every stored version resolves, in both languages', () => {
    for (const { version, docs } of LEGAL_VERSIONS) for (const d of docs) for (const l of ['en', 'ar'] as const) {
      expect(LEGAL_ARCHIVE[version][l][d]).toMatch(/^# /);
    }
  });
  it('URL helpers', () => {
    expect(legalVersionPath('terms', '2026-12-20')).toBe('/legal/terms/v/2026-12-20');
    expect(termsUrlFor(LEGAL_VERSION, 'ar')).toBe(`https://vinomai.com/ar/legal/terms/v/${LEGAL_VERSION}`);
    expect(termsUrlFor(LEGAL_VERSION, 'en')).toBe(`https://vinomai.com/en/legal/terms/v/${LEGAL_VERSION}`);
    expect(termsUrlFor('1999-01-01', 'xx')).toBe(`https://vinomai.com/en/legal/terms/v/${LEGAL_VERSION}`);
    expect(termsUrlFor(null)).toBe(`https://vinomai.com/en/legal/terms/v/${LEGAL_VERSION}`);
    expect(legalUrlFor('refunds', LEGAL_VERSION, 'ar')).toBe(`https://vinomai.com/ar/legal/refunds/v/${LEGAL_VERSION}`);
  });
  it('archived pages pin links to the same version and show the banner', async () => {
    const pinned = pinLinksToVersion(LEGAL_ARCHIVE[LEGAL_VERSION].en.terms, LEGAL_VERSION);
    expect(pinned).toContain(`](/legal/refunds/v/${LEGAL_VERSION})`);
    expect(pinned).not.toContain('](/legal/refunds)');
    const en = await render('en', 'terms', { version: LEGAL_VERSION, md: LEGAL_ARCHIVE[LEGAL_VERSION].en.terms });
    expect(en).toContain('data-testid="legal-archived"');
    expect(en).toContain('Permanent link to this version');
    expect(en).toContain('href="/en/legal/terms"');
    expect(en).toContain(`href="/ar/legal/terms/v/${LEGAL_VERSION}"`);
    const ar = await render('ar', 'terms', { version: LEGAL_VERSION, md: LEGAL_ARCHIVE[LEGAL_VERSION].ar.terms });
    expect(ar).toContain('رابط دائم لهذه النسخة');
    // an older version (simulated) says it was replaced and when
    const old = await render('en', 'terms', { version: '2026-01-01', md: LEGAL_ARCHIVE[LEGAL_VERSION].en.terms });
    expect(old).toContain('Archived version');
    expect(old).toContain('until it was replaced on');
  });
  it('the build is up to date (texts, snapshot, archive)', () => {
    expect(() => execFileSync(process.execPath, ['scripts/build-legal.mjs', '--check'], { stdio: 'pipe' })).not.toThrow();
  });
});

describe('company identity', () => {
  it('footer line is word for word', () => {
    // owner's decision: the registered office, word for word
    expect(REGISTERED_OFFICE).toBe('71-75 Shelton Street, Covent Garden, London, WC2H 9JQ, United Kingdom');
    expect(COMPANY_LINE.en).toBe('Rival Shop Ltd, trading as VINOM AI, a company registered in England and Wales (Company No. 16752484). Registered office: 71-75 Shelton Street, Covent Garden, London, WC2H 9JQ, United Kingdom.');
    expect(COMPANY_LINE.ar).toBe('Rival Shop Ltd، تعمل تحت الاسم التجاري VINOM AI، شركة مسجّلة في إنجلترا وويلز برقم 16752484. العنوان المسجّل: 71-75 Shelton Street, Covent Garden, London, WC2H 9JQ، المملكة المتحدة.');
    expect(COMPANY.ico.show).toBe(false);
  });
  it('JSON-LD Organization', () => {
    const o = organizationJsonLd();
    expect(o).toMatchObject({ '@type': 'Organization', name: 'VINOM', legalName: 'Rival Shop Ltd', url: 'https://vinomai.com' });
    expect(o.address).toEqual({ '@type': 'PostalAddress', streetAddress: '71-75 Shelton Street, Covent Garden', addressLocality: 'London', postalCode: 'WC2H 9JQ', addressCountry: 'GB' });
    expect(JSON.stringify(o)).not.toMatch(/vat|telephone/i);
  });
});

describe('registered office: one value (config/registered-office.json), exactly this address', () => {
  const OFFICE = '71-75 Shelton Street, Covent Garden, London, WC2H 9JQ, United Kingdom';
  it('every legal document, in both languages and in the stored version, gives exactly this address and no other', () => {
    for (const texts of [LEGAL_TEXTS, ...Object.values(LEGAL_ARCHIVE)]) {
      for (const l of ['en', 'ar'] as const) {
        for (const d of DOCS) {
          const t = (texts as Record<string, Record<string, string>>)[l][d];
          expect(t, `${l}/${d}`).toContain(OFFICE);
          // any mention of Shelton Street is this exact address
          expect(t.split('Shelton').length - 1, `${l}/${d}`).toBe(t.split(OFFICE).length - 1);
          expect(t).not.toMatch(/\[\[REGISTERED_OFFICE/);
        }
      }
    }
  });
  it('Arabic texts isolate the Latin address left-to-right (no "75-71")', () => {
    for (const d of DOCS) expect(LEGAL_TEXTS.ar[d]).toContain(`\u2066${OFFICE}\u2069`);
    for (const d of DOCS) expect(LEGAL_TEXTS.en[d]).not.toContain('\u2066');
  });
});

describe('cookie consent', () => {
  it('round-trips and defaults to no analytics', () => {
    const now = Date.now();
    expect(parseConsent(serializeConsent({ analytics: false }, now))).toEqual({ analytics: false, advertising: false, at: Math.floor(now / 1000) });
    expect(parseConsent(serializeConsent({ analytics: false, advertising: true }, now))?.advertising).toBe(true);
    expect(parseConsent(`v1.1.${Math.floor(now / 1000)}`)).toEqual({ analytics: true, advertising: false, at: Math.floor(now / 1000) }); // older choices: no ads
    expect(parseConsent(serializeConsent({ analytics: true }, now))?.analytics).toBe(true);
    expect(parseConsent(undefined)).toBeNull();
    expect(parseConsent('yes')).toBeNull();
  });
  it('asks again after 6 months', () => {
    const old = Date.now() - (CONSENT_MAX_AGE + 60) * 1000;
    expect(parseConsent(serializeConsent({ analytics: true }, old))).toBeNull();
  });
});

describe('refund policy 2026-12-23: 14 days, unused credits, same rule for renewals and business users', () => {
  it('says it in English and Arabic, in the policy and in the Terms summary', () => {
    const en = LEGAL_TEXTS.en.refunds; const ar = LEGAL_TEXTS.ar.refunds;
    expect(en).toContain('14 days of the renewal date');
    expect(en).toContain('Business Users get the same refund as Consumers');
    expect(en).not.toContain('Monthly and yearly renewals are **not refundable**');
    expect(ar).toContain('14 يوماً من تاريخ التجديد');
    expect(ar).toContain('يحصل المستخدمون التجاريون على الاسترداد نفسه');
    expect(LEGAL_TEXTS.en.terms).toContain('Unused purchases (all users)');
    expect(LEGAL_TEXTS.ar.terms).toContain('المشتريات غير المستخدمة (جميع المستخدمين)');
    expect(LEGAL_TEXTS.en.terms).not.toContain('Subscription renewals (monthly or yearly):** not refundable');
  });
  it('the older version stays frozen as published', () => {
    expect(LEGAL_ARCHIVE['2026-12-20'].en.refunds).toContain('Monthly and yearly renewals are **not refundable**');
    expect(LEGAL_ARCHIVE['2026-12-20'].en.refunds).toContain('20 December 2026');
  });
});

describe('legal versions: real publication day', () => {
  it('the current version shows the day it went live, never a future day; 2026-12-24 stays frozen but shows 23 December', async () => {
    const { LEGAL_VERSIONS: V } = await import('@/lib/content/legal-version.generated');
    const { legalDateOf } = await import('@/config/company');
    expect(V[0].version).toBe('2026-12-24.2');
    expect(legalDateOf('2026-12-24.2')).toBe('2026-12-24');
    expect(legalDateOf('2026-12-23.4')).toBe('2026-12-23');
    expect(legalDateOf('2026-12-23.3')).toBe('2026-12-23');
    expect(legalDateOf('2026-12-24')).toBe('2026-12-23');
    expect(V.map((v) => v.version)).toEqual(['2026-12-24.2', '2026-12-23.4', '2026-12-23.3', '2026-12-24', '2026-12-23', '2026-12-20']);
    const fs = await import('node:fs');
    expect(fs.readFileSync('content/legal/versions/2026-12-24/en/terms.md', 'utf8')).toContain('24 December 2026');
    expect(fs.readFileSync('content/legal/versions/2026-12-23.3/en/terms.md', 'utf8')).toContain('trading as **VINOM AI**');
    expect(fs.readFileSync('content/legal/versions/2026-12-23.3/ar/terms.md', 'utf8')).not.toContain('[[');
    // 2026-12-23.4: the free trial clause (50 once, 30 days, no renewal); the older text stays as it was
    expect(fs.readFileSync('content/legal/versions/2026-12-23.4/en/terms.md', 'utf8')).toContain('**expire 30 days after they are given**');
    expect(fs.readFileSync('content/legal/versions/2026-12-23.4/ar/terms.md', 'utf8')).toContain('**تنتهي صلاحيته بعد 30 يوماً من منحه**');
    expect(fs.readFileSync('content/legal/versions/2026-12-23.3/en/terms.md', 'utf8')).not.toContain('Free trial Credits');
    // 2026-12-24.2: plan changes only at the end of a period (6.7); unused subscription Credits carry over (5.4)
    for (const [L, carry, change] of [['en', 'Unused Subscription Credits carry over', '**Changing plans.**'], ['ar', 'والرصيد غير المستخدم ينتقل إلى الفترات التالية', '**تغيير الخطة.**']]) {
      const now = fs.readFileSync(`content/legal/versions/2026-12-24.2/${L}/terms.md`, 'utf8');
      expect(now).toContain(carry);
      expect(now).toContain(change);
      expect(now).not.toMatch(/Upgrades take effect immediately|تسري الترقيات فوراً/);
      // the version customers agreed to before stays as it was
      expect(fs.readFileSync(`content/legal/versions/2026-12-23.4/${L}/terms.md`, 'utf8')).toMatch(/Upgrades take effect immediately|تسري الترقيات فوراً/);
    }
  });
});
