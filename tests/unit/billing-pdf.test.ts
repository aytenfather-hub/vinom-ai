import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderBillingPdf } from '@/lib/server/billing/pdf';
import type { BillingDoc } from '@/lib/billing/types';

const invoice: BillingDoc = {
  kind: 'invoice',
  number: 'VIN-2026-000001',
  issuedAt: '2026-12-20T10:15:00Z',
  paidAt: '2026-12-20T10:15:00Z',
  period: { start: '2026-12-20', end: '2027-01-19' },
  currency: 'USD',
  lines: [
    {
      description: { en: 'Pro plan — monthly', ar: 'باقة Pro — شهري' },
      detail: { en: '1,200 credits per month', ar: '1,200 رصيد شهريًا' },
      quantity: 1,
      unitAmount: 2900,
      amount: 2900,
    },
  ],
  total: 2900,
  customer: {
    name: 'Layla Haddad',
    email: 'layla@example.com',
    country: 'AE',
    companyName: 'Haddad Studio FZ-LLC',
    companyAddress: 'Office 1204, Al Shatha Tower\nDubai Media City, Dubai',
  },
  payment: { brand: 'visa', last4: '4242', transactionId: 'pi_test_123' },
  receiptUrl: 'https://pay.stripe.com/receipts/payment/test_receipt_123',
  verifyUrl: 'https://vinomai.com/verify/inv_7f3k9q2m8x',
};

const creditNote: BillingDoc = {
  kind: 'credit_note',
  number: 'VCN-2026-000001',
  issuedAt: '2026-12-22T09:00:00Z',
  currency: 'USD',
  lines: [
    {
      description: { en: 'Refund — Pro plan — monthly', ar: 'استرداد — باقة Pro — شهري' },
      quantity: 1,
      unitAmount: 2900,
      amount: 2900,
    },
  ],
  total: 2900,
  customer: { name: 'Layla Haddad', email: 'layla@example.com', country: 'AE' },
  payment: { brand: 'visa', last4: '4242', transactionId: 'pi_test_123' },
  original: { number: 'VIN-2026-000001', issuedAt: '2026-12-20T10:15:00Z' },
  reason: { en: 'Refund requested within 14 days of purchase', ar: 'طلب استرداد خلال 14 يومًا من الشراء' },
  verifyUrl: 'https://vinomai.com/verify/cn_4d8w1z6r0p',
};

const OUT = process.env.BILLING_PDF_OUT || path.join(os.tmpdir(), 'vinom-billing-pdf');

function hasTool(bin: string): boolean {
  try {
    execFileSync(bin, ['-v'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
const pdftotext = hasTool('pdftotext');

async function render(doc: BillingDoc, name: string) {
  const bytes = await renderBillingPdf(doc);
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, name);
  fs.writeFileSync(file, bytes);
  return { bytes, file, raw: Buffer.from(bytes).toString('latin1') };
}

const text = (file: string) => execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' });

describe('renderBillingPdf', () => {
  for (const [doc, name] of [
    [invoice, 'sample-invoice.pdf'],
    [creditNote, 'sample-credit-note.pdf'],
  ] as const) {
    describe(doc.kind, () => {
      it('is a one-page A4 PDF with the verify link embedded', async () => {
        const { bytes, raw } = await render(doc, name);
        expect(Buffer.from(bytes.slice(0, 5)).toString('latin1')).toBe('%PDF-');
        expect(raw).toMatch(/\/MediaBox \[0 0 595\.28 841\.89\]/);
        expect(raw.match(/\/Type \/Page\b/g)).toHaveLength(1);
        expect(raw).toContain(`/URI (${doc.verifyUrl})`);
        // fonts are embedded (subsets), never the 14 standard fonts
        expect(raw).toMatch(/\/FontFile2/);
        expect(raw).not.toMatch(/\/BaseFont \/Helvetica/);
      });

      it.skipIf(!pdftotext)('is an order/refund record: Stripe is merchant of record, no tax line of ours', async () => {
        const { file } = await render(doc, name);
        const t = text(file);
        expect(t).not.toMatch(/VAT/i);
        expect(t).not.toMatch(/ضريبة/);
        expect(t).not.toMatch(/\bInvoice\b/);
        expect(t).toContain(doc.kind === 'invoice' ? 'Order record' : 'Refund record');
        expect(t.replace(/\s+/g, '')).toContain(doc.kind === 'invoice' ? 'TOTALCHARGEDBYSTRIPE' : 'TOTALREFUNDEDBYSTRIPE');
        expect(t).toContain('(incl. any applicable tax)');
        expect(t.replace(/\s+/g, ' ')).toContain('Lemon Squeezy LLC (a Stripe company) is the merchant of record');
        expect(t).toContain(doc.number);
        expect(t).toContain('Rival Shop Ltd');
        expect(t).toContain('16752484');
        expect(t).toContain('$29.00');
        expect(t).toContain(doc.verifyUrl);
        expect(t).toContain('71-75 Shelton Street, Covent Garden');
        expect(t).toContain('London WC2H 9JQ');
        expect(t.replace(/\s+/g, ' ')).toContain('Registered office: 71-75 Shelton Street, Covent Garden, London, WC2H 9JQ, United Kingdom.');
        if (doc.kind === 'invoice') {
          expect(t).toMatch(/Visa\s+•••• 4242/);
          expect(t).toContain('pi_test_123');
          expect(t).toContain('20 December 2026');
          expect(t).toContain('Haddad Studio FZ-LLC');
          expect(t).toContain('https://pay.stripe.com/receipts/payment/test_receipt_123');
        } else {
          expect(t).toContain('VIN-2026-000001');
          expect(t).not.toContain('Haddad Studio');
        }
      });
    });
  }
});
