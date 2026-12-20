/**
 * VINOM order records and refund records as PDF — server-side, pure JS (pdfkit + fontkit), no browser, no paid
 * service. Stripe is the merchant of record (Managed Payments) and issues the official receipt; this document is our
 * record of the order, so it has no tax line of ours: only the total charged (prices are tax-inclusive).
 * A4, bilingual on one page: English reads left-aligned, Arabic right-aligned, Arabic shaped and in bidi order
 * (see ./pdf-text). Every value comes from the BillingDoc or COMPANY.
 */
import 'server-only';
import PDFDocument from 'pdfkit';
import { COMPANY, COMPANY_LINE } from '@/config/company';
import type { BillingDoc, BillingLine, Currency, L10nText } from '@/lib/billing/types';
import { brandSvg, drawQr, drawSvg, svgExtent } from './pdf-brand';
import { defaultFontPath, registerFonts } from './pdf-fonts';
import { detectDir, drawLines, drawText, layoutText, measureText, type TextStyle } from './pdf-text';

/* ── brand ─────────────────────────────────────────────────────────────────────────────────────────────── */
const INK = '#0B0A0F';
const BONE = '#F3EFE6';
const EMBER = '#FF4A1C';
const MUTED = '#5E5866';
const RULE = '#DCD6CB';

/* ── page (A4 in pt) ───────────────────────────────────────────────────────────────────────────────────── */
const PW = 595.28;
const PH = 841.89;
const L = 48;
const R = PW - 48;
const W = R - L;
const FOOT_TOP = PH - 86;
const CONTENT_BOTTOM = FOOT_TOP - 18;

/* ── copy (labels only; values come from the document) ─────────────────────────────────────────────────── */
const T = {
  invoice: { en: 'Order record', ar: 'سجل الطلب' },
  creditNote: { en: 'Refund record', ar: 'سجل الاسترداد' },
  invoiceNo: { en: 'Order record no.', ar: 'رقم سجل الطلب' },
  creditNo: { en: 'Refund record no.', ar: 'رقم سجل الاسترداد' },
  issued: { en: 'Issue date', ar: 'تاريخ الإصدار' },
  paid: { en: 'Payment date', ar: 'تاريخ الدفع' },
  period: { en: 'Period', ar: 'فترة الاشتراك' },
  credits: { en: 'For order', ar: 'يخص الطلب' },
  reason: { en: 'Reason', ar: 'السبب' },
  from: { en: 'Issued by', ar: 'صادر عن' },
  billedTo: { en: 'Customer', ar: 'العميل' },
  issuedTo: { en: 'Customer', ar: 'العميل' },
  tradingAs: { en: `trading as ${COMPANY.brand}`, ar: `تتداول باسم ${COMPANY.brand}` },
  companyNo: { en: `Company No. ${COMPANY.number}`, ar: `رقم الشركة ${COMPANY.number}` },
  description: { en: 'Description', ar: 'الوصف' },
  qty: { en: 'Qty', ar: 'الكمية' },
  unit: { en: 'Unit price', ar: 'سعر الوحدة' },
  amount: { en: 'Amount', ar: 'المبلغ' },
  total: { en: 'Total charged by Stripe', ar: 'الإجمالي الذي حصّله Stripe' },
  totalCredit: { en: 'Total refunded by Stripe', ar: 'الإجمالي الذي أعاده Stripe' },
  inclTax: { en: '(incl. any applicable tax)', ar: '(شاملاً أي ضرائب مطبّقة)' },
  mor: {
    en: 'Link / Lemon Squeezy LLC (a Stripe company) is the merchant of record and issues the official receipt. This is VINOM’s record of your order.',
    ar: 'Link / Lemon Squeezy LLC (شركة تابعة لـStripe) هي البائع الرسمي وتصدر الإيصال الرسمي. هذا سجل VINOM لطلبك.',
  },
  payment: { en: 'Payment method', ar: 'وسيلة الدفع' },
  transaction: { en: 'Transaction ID', ar: 'رقم المعاملة' },
  verify: { en: 'Verify this document', ar: 'تحقّق من هذا المستند' },
  verifyHint: {
    en: 'Scan the code or open the link to confirm this document was issued by VINOM.',
    ar: 'امسح الرمز أو افتح الرابط للتأكّد من أن هذا المستند صادر عن VINOM.',
  },
  paidStamp: { en: 'PAID', ar: 'مدفوعة' },
  creditStamp: { en: 'CREDIT', ar: 'دائن' },
  page: { en: 'Page', ar: 'صفحة' },
  of: { en: 'of', ar: 'من' },
  continued: { en: 'continued', ar: 'تابع' },
} satisfies Record<string, L10nText>;

/* ── formatting ────────────────────────────────────────────────────────────────────────────────────────── */
const moneyFmt = new Map<Currency, Intl.NumberFormat>();
export function formatMoney(minor: number, currency: Currency): string {
  let f = moneyFmt.get(currency);
  if (!f) moneyFmt.set(currency, (f = new Intl.NumberFormat('en-US', { style: 'currency', currency })));
  return f.format(minor / 100);
}

const dateFmt = {
  en: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
  ar: new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
};
/** "20 December 2026" / "20 ديسمبر 2026" (Western digits). Spaces are non-breaking so a date never wraps. */
export function formatDate(iso: string): L10nText {
  const d = new Date(iso);
  const nb = (s: string) => s.replace(/ /g, '\u00A0');
  return { en: nb(dateFmt.en.format(d)), ar: nb(dateFmt.ar.format(d)) };
}

function countryName(country: string): L10nText {
  const c = country.trim();
  if (/^[A-Za-z]{2}$/.test(c)) {
    try {
      const en = new Intl.DisplayNames('en', { type: 'region' }).of(c.toUpperCase());
      const ar = new Intl.DisplayNames('ar', { type: 'region' }).of(c.toUpperCase());
      if (en && ar && en !== c.toUpperCase()) return { en, ar };
    } catch {
      /* fall through */
    }
  }
  return { en: c, ar: c };
}

const CARD_BRANDS: Record<string, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  american_express: 'American Express',
  discover: 'Discover',
  diners: 'Diners Club',
  jcb: 'JCB',
  unionpay: 'UnionPay',
};
function cardLabel(brand?: string, last4?: string): string | null {
  const b = brand ? (CARD_BRANDS[brand.toLowerCase()] ?? brand.charAt(0).toUpperCase() + brand.slice(1)) : '';
  const tail = last4 ? `•••• ${last4}` : '';
  const s = [b, tail].filter(Boolean).join('  ');
  return s || null;
}

/* ── text styles ───────────────────────────────────────────────────────────────────────────────────────── */
const S = {
  labelEn: { size: 6.4, weight: 600, color: MUTED, tracking: 1 } as TextStyle,
  labelAr: { size: 7.8, weight: 500, color: MUTED } as TextStyle,
  valueEn: { size: 10, weight: 500, color: INK } as TextStyle,
  valueAr: { size: 9.8, weight: 500, color: INK, latin: 'plex' } as TextStyle,
  bodyEn: { size: 8.8, weight: 400, color: INK } as TextStyle,
  bodyAr: { size: 9.2, weight: 400, color: INK, latin: 'plex' } as TextStyle,
  mutedEn: { size: 8.4, weight: 400, color: MUTED } as TextStyle,
  mutedAr: { size: 8.8, weight: 400, color: MUTED, latin: 'plex' } as TextStyle,
};

type Pdf = PDFKit.PDFDocument;

/* ── building blocks ───────────────────────────────────────────────────────────────────────────────────── */

function hairline(pdf: Pdf, x1: number, x2: number, y: number, color = RULE, width = 0.6): void {
  pdf.save().moveTo(x1, y).lineTo(x2, y).lineWidth(width).strokeColor(color).stroke().restore();
}

/** EN label (caps, tracked) at the left edge and AR label at the right edge, on one baseline. */
function labelRow(pdf: Pdf, label: L10nText, x: number, w: number, y: number): number {
  const en = label.en.toUpperCase();
  const fits = measureText(pdf, en, S.labelEn) + measureText(pdf, label.ar, S.labelAr, 'rtl') + 6 <= w;
  drawText(pdf, en, S.labelEn, { x, y });
  // too narrow for both on one line: the Arabic label goes under the English one
  drawText(pdf, label.ar, S.labelAr, { x: x + w, y: fits ? y : y + 11, align: 'right', dir: 'rtl' });
  return fits ? 0 : 11;
}

/**
 * An English text and its Arabic counterpart: on one line (EN left, AR right) when both fit with a gap,
 * otherwise stacked (EN, then AR right-aligned). Returns the next baseline.
 */
function pair(pdf: Pdf, t: L10nText, x: number, w: number, y: number, en: TextStyle, ar: TextStyle, gap = 14): number {
  const enLines = layoutText(pdf, t.en, en, detectDir(t.en), w);
  const arLines = layoutText(pdf, t.ar, ar, 'rtl', w);
  const enW = Math.max(0, ...enLines.map((l) => l.width));
  const arW = Math.max(0, ...arLines.map((l) => l.width));
  const leadEn = en.size * 1.42;
  const leadAr = ar.size * 1.5;
  if (enLines.length === 1 && arLines.length === 1 && enW + arW + gap <= w) {
    drawLines(pdf, enLines, en, { x, y });
    drawLines(pdf, arLines, ar, { x: x + w, y, align: 'right', dir: 'rtl' });
    return y + Math.max(leadEn, leadAr);
  }
  const a = drawLines(pdf, enLines, en, { x, y, leading: leadEn });
  const b = drawLines(pdf, arLines, ar, { x: x + w, y: a.next, align: 'right', dir: 'rtl', leading: leadAr });
  return b.next;
}

/** One meta cell: label row, then the EN value and (when it differs) the AR value. Returns the bottom y. */
function metaCell(pdf: Pdf, label: L10nText, value: L10nText | string, x: number, w: number, top: number): number {
  let y = top + 23 + labelRow(pdf, label, x, w, top + 7);
  if (typeof value === 'string') {
    const d = drawText(pdf, value, S.valueEn, { x, y, width: w, dir: detectDir(value) });
    return d.lastBaseline + 4;
  }
  const a = drawText(pdf, value.en, S.valueEn, { x, y, width: w });
  y = a.next + 1;
  const b = drawText(pdf, value.ar, S.valueAr, { x, y, width: w, dir: 'rtl', leading: S.valueAr.size * 1.5 });
  return b.lastBaseline + 4;
}

/** Brand header: EN lockup (mark + VINOM) at left, the Arabic wordmark at right. Returns the bottom y. Also used by the evidence PDF. */
export function header(pdf: Pdf, compact = false): number {
  pdf.rect(0, 0, PW, 4).fill(EMBER);
  const top = compact ? 26 : 34;
  const h = compact ? 20 : 28; // mark height in pt
  const en = brandSvg('vinom-wordmark-on-light.svg');
  if (en) {
    // the lockup minus the small "AI" (#C2300A) — invoices are issued under the trading name VINOM
    const scale = h / 110;
    drawSvg(pdf, en, L, top, scale, { keep: (s) => s.fill.toUpperCase() !== '#C2300A' });
  } else {
    pdf.roundedRect(L, top, h, h, h * 0.24).fill(EMBER);
    drawText(pdf, COMPANY.brand, { size: h * 0.62, weight: 600, color: INK, tracking: 1 }, { x: L + h + 8, y: top + h * 0.75 });
  }
  const ar = brandSvg('vinom-wordmark-ar-on-light.svg');
  if (ar) {
    const letters = (s: { t: { s: number } }) => s.t.s === 1; // the mark sits in a scaled group; keep the letters only
    const scale = (h * 0.68) / 110;
    const [, maxX] = svgExtent(ar, letters);
    drawSvg(pdf, ar, R - maxX * scale, top + h * 0.06, scale, { keep: letters });
  }
  return top + h;
}

/* ── the document ──────────────────────────────────────────────────────────────────────────────────────── */

export async function renderBillingPdf(doc: BillingDoc): Promise<Uint8Array> {
  const isCredit = doc.kind === 'credit_note';
  const title = isCredit ? T.creditNote : T.invoice;
  const pdf = new PDFDocument({
    size: 'A4',
    margin: 0,
    bufferPages: true,
    font: defaultFontPath(),
    lang: 'en-GB',
    displayTitle: true,
    info: {
      Title: `${title.en} ${doc.number} · ${title.ar}`,
      Author: `${COMPANY.legalName} (${COMPANY.brand})`,
      Subject: `${title.en} ${doc.number}`,
      Creator: COMPANY.brand,
      Producer: COMPANY.brand,
      CreationDate: new Date(doc.issuedAt),
      ModDate: new Date(doc.issuedAt),
    },
  });
  registerFonts(pdf);
  const chunks: Buffer[] = [];
  pdf.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);
  });

  let y = header(pdf);

  /* hero: title in both languages */
  y += 40;
  drawText(pdf, title.en, { size: 27, weight: 500, color: INK, tracking: -0.3 }, { x: L, y });
  drawText(pdf, title.ar, { size: 25, weight: 500, color: INK }, { x: R, y: y + 1, align: 'right', dir: 'rtl' });
  pdf.save().rect(L, y + 12, 22, 2).fill(EMBER).restore();
  pdf.save().rect(R - 22, y + 12, 22, 2).fill(EMBER).restore();
  y += 30;

  /* meta band */
  type Cell = { label: L10nText; value: L10nText | string; weight: number };
  const cells: Cell[] = [{ label: isCredit ? T.creditNo : T.invoiceNo, value: doc.number, weight: 1 }];
  cells.push({ label: T.issued, value: formatDate(doc.issuedAt), weight: 1 });
  if (!isCredit && doc.paidAt) cells.push({ label: T.paid, value: formatDate(doc.paidAt), weight: 1 });
  if (doc.period) {
    const s = formatDate(doc.period.start);
    const e = formatDate(doc.period.end);
    cells.push({ label: T.period, value: { en: `${s.en} – ${e.en}`, ar: `${s.ar} – ${e.ar}` }, weight: 1.2 });
  }
  if (isCredit && doc.original) {
    const d = formatDate(doc.original.issuedAt);
    cells.push({ label: T.credits, value: { en: `${doc.original.number}\n${d.en}`, ar: d.ar }, weight: 1.15 });
  }
  const pad = 15;
  const gap = 16;
  const inner = W - pad * 2 - gap * (cells.length - 1);
  const totalWeight = cells.reduce((a, c) => a + c.weight, 0);
  const metaTop = y;
  const widths = cells.map((c) => (inner * c.weight) / totalWeight);
  // the band's height comes from the cells' line counts, so its background can be drawn behind them
  const cellHeight = (c: Cell, w: number): number => {
    if (typeof c.value === 'string') return 23 + (layoutText(pdf, c.value, S.valueEn, 'ltr', w).length - 1) * 14.2 + 4;
    const en = layoutText(pdf, c.value.en, S.valueEn, 'ltr', w).length;
    const ar = layoutText(pdf, c.value.ar, S.valueAr, 'rtl', w).length;
    return 23 + (en - 1) * 14.2 + 15.2 + (ar - 1) * 14.7 + 4;
  };
  const metaH = Math.max(...cells.map((c, i) => cellHeight(c, widths[i]))) + pad * 2 - 6;
  pdf.save().roundedRect(L, metaTop, W, metaH, 8).fill(BONE).restore();
  {
    let x = L + pad;
    cells.forEach((c, i) => {
      metaCell(pdf, c.label, c.value, x, widths[i], metaTop + pad - 2);
      if (i < cells.length - 1) {
        const vx = x + widths[i] + gap / 2;
        pdf.save().moveTo(vx, metaTop + 12).lineTo(vx, metaTop + metaH - 12).lineWidth(0.5).strokeColor(RULE).stroke().restore();
      }
      x += widths[i] + gap;
    });
  }
  y = metaTop + metaH;

  /* credit note reason */
  if (isCredit && doc.reason) {
    y += 16;
    labelRow(pdf, T.reason, L, W, y);
    y = pair(pdf, doc.reason, L, W, y + 15, S.bodyEn, S.bodyAr);
    y -= 6;
  }

  /* parties */
  y += 26;
  const colW = (W - 36) / 2;
  const sx = L;
  const cx = L + colW + 36;
  labelRow(pdf, T.from, sx, colW, y);
  labelRow(pdf, isCredit ? T.issuedTo : T.billedTo, cx, colW, y);
  hairline(pdf, sx, sx + colW, y + 6);
  hairline(pdf, cx, cx + colW, y + 6);
  const partyTop = y + 22;

  // seller
  let ys = drawText(pdf, COMPANY.legalName, { size: 11.5, weight: 600, color: INK }, { x: sx, y: partyTop }).next + 1;
  ys = pair(pdf, T.tradingAs, sx, colW, ys, S.mutedEn, S.mutedAr);
  ys = pair(pdf, T.companyNo, sx, colW, ys, S.mutedEn, S.mutedAr);
  ys += 3;
  // registered office: shown only when config/registered-office.json has one
  if (COMPANY.address) {
    const a = COMPANY.addressParts;
    ys = drawText(pdf, [a.street, a.area].filter(Boolean).join(', '), S.bodyEn, { x: sx, y: ys, width: colW }).next;
    ys = drawText(pdf, `${[a.city, a.postcode].filter(Boolean).join(' ')}, ${a.country.en}`, S.bodyEn, { x: sx, y: ys, width: colW }).next;
    ys += 3;
  }
  ys = drawText(pdf, COMPANY.email.support, S.bodyEn, { x: sx, y: ys, link: `mailto:${COMPANY.email.support}` }).next;
  ys = drawText(pdf, COMPANY.host, S.bodyEn, { x: sx, y: ys, link: COMPANY.site }).next;

  // customer
  const cu = doc.customer;
  const nameDir = detectDir(cu.name);
  let yc = drawText(pdf, cu.name, { size: 11.5, weight: 600, color: INK }, { x: cx, y: partyTop, width: colW, dir: nameDir, align: 'left' }).next + 1;
  if (cu.companyName) yc = drawText(pdf, cu.companyName, { ...S.bodyEn, weight: 500 }, { x: cx, y: yc, width: colW, dir: detectDir(cu.companyName), align: 'left' }).next;
  if (cu.companyAddress) {
    yc = drawText(pdf, cu.companyAddress, S.bodyEn, { x: cx, y: yc, width: colW, dir: detectDir(cu.companyAddress), align: 'left' }).next;
  }
  yc += 3;
  yc = drawText(pdf, cu.email, S.bodyEn, { x: cx, y: yc, width: colW }).next;
  if (cu.country) yc = pair(pdf, countryName(cu.country), cx, colW, yc, S.bodyEn, S.bodyAr);

  y = Math.max(ys, yc) + 14;

  /* line items */
  const cur = doc.currency;
  const amountR = R - 12;
  const unitR = amountR - 96;
  const qtyR = unitR - 92;
  const descX = L + 12;
  const descW = qtyR - 54 - descX;
  const tableHead = (top: number): number => {
    pdf.save().roundedRect(L, top, W, 34, 6).fill(BONE).restore();
    drawText(pdf, T.description.en.toUpperCase(), S.labelEn, { x: descX, y: top + 20 });
    drawText(pdf, T.description.ar, S.labelAr, { x: descX + descW, y: top + 20, align: 'right', dir: 'rtl' });
    const num = (t: L10nText, r: number) => {
      drawText(pdf, t.en.toUpperCase(), S.labelEn, { x: r, y: top + 14, align: 'right' });
      drawText(pdf, t.ar, S.labelAr, { x: r, y: top + 26, align: 'right', dir: 'rtl' });
    };
    num(T.qty, qtyR);
    num(T.unit, unitR);
    num({ en: `${T.amount.en} (${cur})`, ar: `${T.amount.ar} (${cur})` }, amountR);
    return top + 34;
  };
  y = tableHead(y);

  const pageBreak = (need: number): void => {
    if (y + need <= CONTENT_BOTTOM) return;
    pdf.addPage({ size: 'A4', margin: 0 });
    y = header(pdf, true) + 26;
    drawText(pdf, `${title.en} ${doc.number} — ${T.continued.en}`, S.mutedEn, { x: L, y });
    drawText(pdf, `${title.ar} ${doc.number} — ${T.continued.ar}`, S.mutedAr, { x: R, y, align: 'right', dir: 'rtl' });
    y = tableHead(y + 14);
  };

  const rowHeight = (ln: BillingLine): number => {
    // measure by laying out the description pair the same way pair() will
    const fits = (t: L10nText, en: TextStyle, ar: TextStyle) =>
      measureText(pdf, t.en, en) + measureText(pdf, t.ar, ar, 'rtl') + 14 <= descW;
    let h = 22 + (fits(ln.description, S.valueEn, S.valueAr) ? 0 : 15);
    if (ln.detail) h += 13 + (fits(ln.detail, S.mutedEn, S.mutedAr) ? 0 : 13);
    return h + 10;
  };

  for (const ln of doc.lines) {
    pageBreak(rowHeight(ln));
    const base = y + 22;
    let yy = pair(pdf, ln.description, descX, descW, base, S.valueEn, S.valueAr);
    if (ln.detail) yy = pair(pdf, ln.detail, descX, descW, yy - 1, S.mutedEn, S.mutedAr);
    const num: TextStyle = { size: 10, weight: 400, color: INK, tnum: true };
    drawText(pdf, ln.quantity.toLocaleString('en-US'), num, { x: qtyR, y: base, align: 'right' });
    drawText(pdf, formatMoney(ln.unitAmount, cur), num, { x: unitR, y: base, align: 'right' });
    drawText(pdf, formatMoney(ln.amount, cur), { ...num, weight: 500 }, { x: amountR, y: base, align: 'right' });
    y = yy - 2;
    hairline(pdf, L, R, y);
  }

  /* total (right) · payment (left) · stamp (between them) */
  pageBreak(100);
  y += 4;
  const tTop = y;
  const totalLabel = isCredit ? T.totalCredit : T.total;
  const amountText = formatMoney(doc.total, cur);
  const amountStyle: TextStyle = { size: 20, weight: 600, color: INK, tnum: true, tracking: -0.3 };
  const tLabelEn: TextStyle = { ...S.labelEn, size: 7.2, color: INK };
  const tLabelAr: TextStyle = { ...S.labelAr, size: 9, color: INK, weight: 600 };
  const qualEn: TextStyle = { ...S.mutedEn, size: 6.8 };
  const qualAr: TextStyle = { ...S.mutedAr, size: 7.6 };
  // the total is a right-aligned stack: label (EN, AR), amount, currency + "incl. any applicable tax" (EN, AR)
  const blockW = Math.max(
    measureText(pdf, totalLabel.en.toUpperCase(), tLabelEn),
    measureText(pdf, totalLabel.ar, tLabelAr, 'rtl'),
    measureText(pdf, amountText, amountStyle),
    measureText(pdf, `${cur}  ${T.inclTax.en}`, qualEn),
  );
  const totalX = Math.min(unitR - 40, amountR - blockW - 12);
  pdf.save().moveTo(totalX, tTop + 2).lineTo(R, tTop + 2).lineWidth(1.2).strokeColor(INK).stroke().restore();
  drawText(pdf, totalLabel.en.toUpperCase(), tLabelEn, { x: amountR, y: tTop + 16, align: 'right' });
  drawText(pdf, totalLabel.ar, tLabelAr, { x: amountR, y: tTop + 29, align: 'right', dir: 'rtl' });
  drawText(pdf, amountText, amountStyle, { x: amountR, y: tTop + 54, align: 'right' });
  drawText(pdf, `${cur}  ${T.inclTax.en}`, qualEn, { x: amountR, y: tTop + 66, align: 'right' });
  drawText(pdf, T.inclTax.ar, qualAr, { x: amountR, y: tTop + 77, align: 'right', dir: 'rtl' });

  const pay = doc.payment;
  const card = pay ? cardLabel(pay.brand, pay.last4) : null;
  const payW = 160;
  let yp = tTop + 22;
  if (card) {
    yp += labelRow(pdf, T.payment, L, payW, yp);
    yp = drawText(pdf, card, { ...S.valueEn, tracking: 0.2 }, { x: L, y: yp + 16 }).next + 4;
  }
  if (pay?.transactionId) {
    yp += labelRow(pdf, T.transaction, L, payW, yp);
    yp = drawText(pdf, pay.transactionId, { ...S.bodyEn, size: 9 }, { x: L, y: yp + 15, width: payW }).next;
  }

  {
    const color = isCredit ? MUTED : EMBER;
    const word = isCredit ? T.creditStamp : T.paidStamp;
    const sw = 136;
    const sh = 60;
    // centred in the gap, but never over the total's labels (half the rotated width is ~73pt)
    const scx = Math.min((L + payW + totalX) / 2 + 4, totalX - 84);
    const scy = tTop + 50;
    pdf.save();
    pdf.rotate(-11, { origin: [scx, scy] });
    pdf.strokeOpacity(0.9);
    pdf.roundedRect(scx - sw / 2, scy - sh / 2, sw, sh, 9).lineWidth(1.8).strokeColor(color).stroke();
    pdf.roundedRect(scx - sw / 2 + 4, scy - sh / 2 + 4, sw - 8, sh - 8, 6).lineWidth(0.6).strokeColor(color).stroke();
    const stampDate = !isCredit && doc.paidAt ? doc.paidAt : doc.issuedAt;
    drawText(pdf, formatDate(stampDate).en.toUpperCase(), { size: 5.4, weight: 600, color, tracking: 1.4, opacity: 0.9 }, { x: scx + 0.7, y: scy - 15.5, align: 'center' });
    drawText(pdf, word.en, { size: 19, weight: 600, color, tracking: 5.5, opacity: 0.9 }, { x: scx + 2.75, y: scy + 3, align: 'center' });
    drawText(pdf, word.ar, { size: 12.5, weight: 600, color, opacity: 0.9 }, { x: scx, y: scy + 20, align: 'center', dir: 'rtl' });
    pdf.restore();
  }
  y = Math.max(tTop + 88, yp);

  /* merchant of record + Stripe's official receipt */
  hairline(pdf, L, R, y);
  y = pair(pdf, T.mor, L, W, y + 14, S.mutedEn, S.mutedAr);
  if (doc.receiptUrl) y = drawText(pdf, doc.receiptUrl, { size: 8.2, weight: 500, color: EMBER }, { x: L, y: y + 1, width: W, link: doc.receiptUrl }).next;

  /* verify (QR) — pinned above the footer on the last page */
  const qr = 78;
  let vTop = Math.max(y + 16, CONTENT_BOTTOM - qr);
  if (vTop + qr > CONTENT_BOTTOM) {
    pdf.addPage({ size: 'A4', margin: 0 });
    header(pdf, true);
    vTop = CONTENT_BOTTOM - qr;
  }
  hairline(pdf, L, R, vTop - 14);
  pdf.save().roundedRect(L, vTop, qr, qr, 6).lineWidth(0.6).strokeColor(RULE).stroke().restore();
  drawQr(pdf, doc.verifyUrl, L + 3, vTop + 3, qr - 6, INK);
  pdf.link(L, vTop, qr, qr, doc.verifyUrl);
  const vx = L + qr + 18;
  const vw = R - vx;
  let yv = vTop + 14;
  yv = pair(pdf, T.verify, vx, vw, yv, { size: 10, weight: 600, color: INK }, { size: 10.5, weight: 600, color: INK, latin: 'plex' });
  yv = drawText(pdf, doc.verifyUrl, { size: 8.6, weight: 500, color: EMBER }, { x: vx, y: yv + 1, width: vw, link: doc.verifyUrl }).next + 3;
  yv = drawText(pdf, T.verifyHint.en, S.mutedEn, { x: vx, y: yv, width: vw }).next;
  drawText(pdf, T.verifyHint.ar, S.mutedAr, { x: vx, y: yv, width: vw, dir: 'rtl' });

  /* footer on every page */
  const range = pdf.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    pdf.switchToPage(i);
    hairline(pdf, L, R, FOOT_TOP);
    let yf = FOOT_TOP + 15;
    yf = drawText(pdf, COMPANY_LINE.en, { size: 6.7, weight: 400, color: MUTED }, { x: L, y: yf, width: W, leading: 9.6 }).next + 2;
    drawText(pdf, COMPANY_LINE.ar, { size: 7.6, weight: 400, color: MUTED, latin: 'plex' }, { x: L, y: yf, width: W, dir: 'rtl', leading: 11.4 });
    if (range.count > 1) {
      const n = i - range.start + 1;
      drawText(pdf, `${T.page.en} ${n} ${T.of.en} ${range.count}`, { ...S.labelEn, size: 6 }, { x: L, y: FOOT_TOP - 6 });
      drawText(pdf, `${T.page.ar} ${n} ${T.of.ar} ${range.count}`, { ...S.labelAr, size: 7 }, { x: R, y: FOOT_TOP - 6, align: 'right', dir: 'rtl' });
    }
  }

  pdf.end();
  const buf = await done;
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}
