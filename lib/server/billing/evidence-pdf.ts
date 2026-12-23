/**
 * Dispute evidence pack for one order, as a PDF to send to Stripe or a bank: the order, the customer, the exact
 * immediate-access consent (text, ticked, time, IP, user agent, Terms version), the Terms/Privacy acceptance at
 * sign-up, the first use of the credits, and the documents issued. Same engine, fonts and brand header as the
 * order records (pdfkit + fontkit, bidi for Arabic). Values come only from the stored evidence.
 */
import 'server-only';
import PDFDocument from 'pdfkit';
import { COMPANY } from '@/config/company';
import { CHECKOUT_CONSENT_VERSION, IMMEDIATE_ACCESS_TEXT, checkoutConsentText } from './catalog';
import type { OrderEvidence } from './evidence';
import { header } from './pdf';
import { defaultFontPath, registerFonts } from './pdf-fonts';
import { detectDir, drawText, type TextStyle } from './pdf-text';

const INK = '#0B0A0F';
const BONE = '#F3EFE6';
const EMBER = '#FF4A1C';
const MUTED = '#5E5866';
const RULE = '#DCD6CB';
const PW = 595.28;
const PH = 841.89;
const L = 48;
const R = PW - 48;
const W = R - L;
const BOTTOM = PH - 70;
const LABEL_W = 150;

const S = {
  h1: { size: 20, weight: 500, color: INK, tracking: -0.2 } as TextStyle,
  h2: { size: 7.2, weight: 600, color: EMBER, tracking: 1.2 } as TextStyle,
  label: { size: 8.4, weight: 500, color: MUTED } as TextStyle,
  value: { size: 9, weight: 400, color: INK, latin: 'inter' } as TextStyle,
  strong: { size: 9, weight: 600, color: INK } as TextStyle,
  small: { size: 7.4, weight: 400, color: MUTED } as TextStyle,
};

const fmtUtc = (iso: string | null | undefined) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${d.toISOString().replace('T', ' ').slice(0, 19)} UTC`;
};
const money = (minor: number, currency: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(minor / 100);

export async function renderEvidencePdf(ev: OrderEvidence, opts: { generatedAt?: string; generatedBy?: string } = {}): Promise<Uint8Array> {
  const generatedAt = opts.generatedAt ?? new Date().toISOString();
  const pdf = new PDFDocument({
    size: 'A4',
    margin: 0,
    bufferPages: true,
    font: defaultFontPath(),
    lang: 'en-GB',
    displayTitle: true,
    info: {
      Title: `Order evidence ${ev.order.id}`,
      Author: `${COMPANY.legalName} (${COMPANY.brand})`,
      Subject: 'Payment dispute evidence',
      Creator: COMPANY.brand,
      Producer: COMPANY.brand,
      CreationDate: new Date(generatedAt),
    },
  });
  registerFonts(pdf);
  const chunks: Buffer[] = [];
  pdf.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);
  });

  let y = header(pdf, true) + 34;
  const newPage = () => {
    pdf.addPage({ size: 'A4', margin: 0 });
    y = header(pdf, true) + 30;
  };
  const room = (need: number) => {
    if (y + need > BOTTOM) newPage();
  };
  const rule = () => pdf.save().moveTo(L, y).lineTo(R, y).lineWidth(0.6).strokeColor(RULE).stroke().restore();

  const section = (title: string) => {
    room(90); // never leave a heading alone at the bottom of a page
    y += 14;
    drawText(pdf, title.toUpperCase(), S.h2, { x: L, y });
    y += 6;
    rule();
    y += 14;
  };
  /** label at left, value wrapped in the remaining width (Arabic values right-to-left). */
  const row = (label: string, value: string | null | undefined, o: { strong?: boolean; link?: string; mono?: boolean } = {}) => {
    const v = value == null || value === '' ? '—' : value;
    const dir = detectDir(v);
    const style = o.strong ? S.strong : o.link ? { ...S.value, color: EMBER } : S.value;
    room(16);
    drawText(pdf, label, S.label, { x: L, y, width: LABEL_W - 10 });
    const d = drawText(pdf, v, style, { x: L + LABEL_W, y, width: W - LABEL_W, dir, align: 'left', ...(o.link ? { link: o.link } : {}) });
    y = Math.max(y + 13, d.next) + 2;
  };
  const para = (text: string, style: TextStyle = S.value) => {
    room(16);
    const d = drawText(pdf, text, style, { x: L, y, width: W, dir: detectDir(text), align: 'left' });
    y = d.next + 2;
  };

  /* title */
  drawText(pdf, 'Order evidence', S.h1, { x: L, y });
  drawText(pdf, 'Payment dispute / chargeback response', { ...S.label, size: 9 }, { x: R, y, align: 'right' });
  y += 12;
  pdf.save().rect(L, y, 22, 2).fill(EMBER).restore();
  y += 16;
  {
    const top = y;
    const lines = [
      `Order ${ev.order.id}`,
      `Generated ${fmtUtc(generatedAt)}${opts.generatedBy ? ` by ${opts.generatedBy}` : ''} from append-only records kept for 6 years.`,
      ev.order.livemode ? 'Live payment.' : 'TEST MODE payment (Stripe test mode, no real money).',
    ];
    const h = lines.length * 12 + 16;
    pdf.save().roundedRect(L, top, W, h, 6).fill(BONE).restore();
    y = top + 18;
    for (const ln of lines) {
      drawText(pdf, ln, ln.startsWith('TEST') ? { ...S.strong, color: EMBER } : S.value, { x: L + 12, y, width: W - 24 });
      y += 12;
    }
    y = top + h + 4;
  }

  section('Seller of the service');
  row('Company', `${COMPANY.legalName}, trading as ${COMPANY.brand} (Company No. ${COMPANY.number})`);
  row('Website', COMPANY.site, { link: COMPANY.site });
  row('Payments', 'Processed through Stripe (Stripe Managed Payments). Merchant of record: Link / Lemon Squeezy LLC, a Stripe company, which issues the official receipt.');

  section('Order');
  const product = ev.order.kind === 'subscription'
    ? `Subscription: ${ev.order.planId ?? '?'} plan, ${ev.order.interval === 'year' ? 'billed yearly' : 'billed monthly'} (${ev.order.credits.toLocaleString('en')} credits per month)`
    : `Credit pack ${ev.order.packId ?? ''}: ${ev.order.credits.toLocaleString('en')} credits`;
  row('Product', product, { strong: true });
  row('Price', `${money(ev.order.amountMinor, ev.order.currency)} (price shown, tax included)`);
  row('Status', ev.order.status);
  row('Created', fmtUtc(ev.order.createdAt));
  row('Paid', fmtUtc(ev.order.paidAt));
  row('Stripe Checkout Session', ev.order.stripeSessionId);
  row('Stripe payment', ev.order.paymentRef);
  row('Stripe receipt', ev.order.receiptUrl, ev.order.receiptUrl ? { link: ev.order.receiptUrl } : {});
  row('Terms version', ev.order.termsVersion);
  row('Terms (this version)', ev.order.termsUrl, { link: ev.order.termsUrl });

  section('Customer');
  row('Account id', ev.user.id);
  row('Email', ev.user.email ?? (ev.user.deleted ? 'account deleted' : null));
  row('Name', ev.user.name);
  row('Account created', fmtUtc(ev.user.createdAt));

  section('Consent at checkout (agreement box)');
  if (ev.consent) {
    row('Box ticked', ev.consent.checked ? 'Yes — the order cannot be placed without it' : 'No', { strong: true });
    row('Time', fmtUtc(ev.consent.at));
    row('Words shown', ev.consent.text);
    if (ev.consent.locale === 'ar') row('English translation', ev.consent.textVersion === CHECKOUT_CONSENT_VERSION ? checkoutConsentText('en', ev.order.kind === 'subscription' ? 'subscription' : 'credits') : IMMEDIATE_ACCESS_TEXT.en);
    row('Language', ev.consent.locale === 'ar' ? 'Arabic' : ev.consent.locale === 'en' ? 'English' : ev.consent.locale);
    row('Text version', ev.consent.textVersion);
    row('Terms version', ev.consent.termsVersion);
    row('IP address', ev.consent.ip ?? (ev.consent.legacy ? 'not recorded (order placed before IP logging)' : null));
    row('User agent', ev.consent.userAgent);
  } else para('No consent record.');

  section('Acceptance of Terms and Privacy Policy');
  if (ev.signup.length === 0) para('No sign-up acceptance on record (account opened before this log started).', S.small);
  for (const s of ev.signup) {
    row('How', s.source === 'signup_oauth' ? 'Sign-up with Google/Apple' : 'Sign-up with email (box ticked)');
    row('Time', fmtUtc(s.at));
    row('Terms / Privacy version', `${s.termsVersion} / ${s.privacyVersion}`);
    row('Words shown', s.text);
    row('IP address', s.ip);
    row('User agent', s.userAgent);
    y += 4;
  }

  section('Delivery and first use of the credits');
  if (ev.firstUse) {
    row('First used', fmtUtc(ev.firstUse.at), { strong: true });
    row('Result delivered', fmtUtc(ev.firstUse.capturedAt));
    row('Generation', ev.firstUse.generationId);
    row('Tool / model', [ev.firstUse.tool, ev.firstUse.model].filter(Boolean).join(' · ') || null);
    row('Credits spent', ev.firstUse.credits == null ? null : ev.firstUse.credits.toLocaleString('en'));
    para('Rule: credits are used oldest-first. This is the first successful generation that drew on the credits of this order.', S.small);
  } else para('The credits of this order have not been used yet.');

  section('Documents');
  if (!ev.documents.length) para('No documents issued.', S.small);
  for (const d of ev.documents) {
    row(d.kind === 'credit_note' ? 'Refund record' : 'Order record', `${d.number} · ${fmtUtc(d.issuedAt)} · ${money(d.totalMinor, d.currency)}${d.kind === 'credit_note' ? ' refunded' : ' charged'}`);
    if (d.receiptUrl) row('Stripe receipt', d.receiptUrl, { link: d.receiptUrl });
  }

  /* footer */
  const range = pdf.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    pdf.switchToPage(i);
    pdf.save().moveTo(L, PH - 52).lineTo(R, PH - 52).lineWidth(0.6).strokeColor(RULE).stroke().restore();
    drawText(pdf, `${COMPANY.legalName} (${COMPANY.brand}) · Order ${ev.order.id} · Confidential: personal data for dispute resolution only`, S.small, { x: L, y: PH - 38, width: W - 70 });
    drawText(pdf, `Page ${i - range.start + 1} of ${range.count}`, S.small, { x: R, y: PH - 38, align: 'right' });
  }

  pdf.end();
  const buf = await done;
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}
