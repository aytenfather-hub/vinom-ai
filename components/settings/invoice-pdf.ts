import type { Invoice } from '@/lib/types';
import type { BillingAddressForm } from './schemas';

/**
 * Builds a small single-page PDF invoice entirely in the browser (no library).
 * Uses the built-in Helvetica fonts, so text is limited to Latin-1 (invoices are issued in English; other characters become "?").
 */
const esc = (s: string) => s.replace(/[^\x20-\x7E\xA0-\xFF]/g, '?').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

export function invoicePdf(inv: Invoice, opts: { billTo: BillingAddressForm; email: string; statusLabel: string }): Blob {
  const ops: string[] = [];
  const text = (x: number, y: number, s: string, size = 10, bold = false, gray = false) =>
    ops.push(`BT ${gray ? '0.4 g' : '0 g'} /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${y} Td (${esc(s)}) Tj ET`);
  const rule = (y: number) => ops.push(`0.85 G 0.8 w 50 ${y} m 545 ${y} l S`);
  const date = new Date(inv.createdAt).toISOString().slice(0, 10);
  const amount = `$${inv.amountUsd.toFixed(2)}`;

  text(50, 780, 'VINOM AI', 20, true);
  text(50, 762, 'Make it move.', 9, false, true);
  text(400, 780, 'INVOICE', 20, true);
  text(400, 762, inv.number, 10, false, true);
  rule(740);

  text(50, 715, 'BILLED TO', 8, true, true);
  const b = opts.billTo;
  const lines = [b.name, b.company, b.line1, b.line2, [b.postalCode, b.city].filter(Boolean).join(' '), b.country, opts.email, b.vatId ? `VAT ID: ${b.vatId}` : ''].filter(Boolean);
  lines.forEach((l, i) => text(50, 700 - i * 14, l, 10));

  text(360, 715, 'DETAILS', 8, true, true);
  [['Invoice no.', inv.number], ['Date', date], ['Status', opts.statusLabel], ['Currency', 'USD']].forEach(([k, v], i) => {
    text(360, 700 - i * 14, k, 10, false, true);
    text(450, 700 - i * 14, v, 10);
  });

  const top = 560;
  rule(top + 18);
  text(50, top, 'DESCRIPTION', 8, true, true);
  text(380, top, 'QTY', 8, true, true);
  text(480, top, 'AMOUNT', 8, true, true);
  rule(top - 10);
  text(50, top - 30, inv.description, 11);
  text(380, top - 30, '1', 11);
  text(480, top - 30, amount, 11);
  rule(top - 48);
  text(380, top - 72, 'Subtotal', 10, false, true);
  text(480, top - 72, amount, 10);
  text(380, top - 90, 'Tax', 10, false, true);
  text(480, top - 90, '$0.00', 10);
  text(380, top - 114, 'Total', 12, true);
  text(480, top - 114, amount, 12, true);

  text(50, 90, 'Phase 1 preview - demo invoice generated in your browser. No real payment was taken.', 8, false, true);
  text(50, 76, 'VINOM AI - vinomai.com', 8, false, true);

  const content = ops.join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  // Latin-1 → bytes (offsets above are character offsets = byte offsets for Latin-1)
  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff;
  return new Blob([bytes], { type: 'application/pdf' });
}
