/**
 * Shared shapes for our order records and refund records (kinds 'invoice' / 'credit_note' in the database, kept for
 * the numbering). Stripe is the merchant of record (Managed Payments): it issues the official receipt and handles any
 * tax, so these documents never carry a tax line of ours. Amounts are integers in the currency's minor unit (cents).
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
  total: number; // minor units — the amount Stripe charged (or refunded), including any tax Stripe added
  customer: { name: string; email: string; country?: string; companyName?: string; companyAddress?: string };
  payment?: { brand?: string; last4?: string; transactionId?: string };
  /** credit note only */
  original?: { number: string; issuedAt: string };
  reason?: L10nText;
  /** Stripe's official receipt (charge receipt or hosted invoice page). Absent on documents issued before Managed Payments. */
  receiptUrl?: string;
  /** https://vinomai.com/verify/<opaque token> — no personal data in the URL */
  verifyUrl: string;
}
