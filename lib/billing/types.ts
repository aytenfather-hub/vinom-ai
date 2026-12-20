/**
 * Shared shapes for invoices and credit notes. Amounts are integers in the currency's minor unit (cents).
 * No VAT anywhere: Rival Shop Ltd is not VAT-registered.
 */
export type BillingDocKind = 'invoice' | 'credit_note';
export type Currency = 'USD' | 'GBP' | 'EUR';
export type L10nText = { en: string; ar: string };

export interface BillingLine {
  description: L10nText; // e.g. { en: 'Pro plan — monthly', ar: 'باقة Pro — شهري' }
  detail?: L10nText; // e.g. credits included
  quantity: number;
  unitAmount: number; // minor units
  amount: number; // quantity × unitAmount (credit note: positive numbers; the document kind gives the sign)
}

export interface BillingDoc {
  kind: BillingDocKind;
  number: string; // VIN-2026-000001 / VCN-2026-000001
  issuedAt: string; // ISO
  paidAt?: string; // ISO (invoice)
  period?: { start: string; end: string }; // subscription period (ISO dates)
  currency: Currency;
  lines: BillingLine[];
  total: number; // minor units
  customer: { name: string; email: string; country?: string; companyName?: string; companyAddress?: string };
  payment?: { brand?: string; last4?: string; transactionId?: string };
  /** credit note only */
  original?: { number: string; issuedAt: string };
  reason?: L10nText;
  /** https://vinomai.com/verify/<opaque token> — no personal data in the URL */
  verifyUrl: string;
}
