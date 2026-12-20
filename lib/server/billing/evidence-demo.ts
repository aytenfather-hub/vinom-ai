import 'server-only';
import { IMMEDIATE_ACCESS_TEXT, IMMEDIATE_ACCESS_VERSION } from './catalog';
import { signupConsentText, termsUrlFor, type OrderEvidence, type OrderListRow } from './evidence';

/** Demo-mode sample evidence (no database): two orders of the demo Pro user, one used and one not. */
const V = '2026-12-20';
const base = (id: string, o: Partial<OrderEvidence['order']>): OrderEvidence['order'] => ({
  id, userId: 'u_pro', kind: 'credits', planId: null, interval: null, packId: 'pack-500', credits: 525, amountMinor: 2200, currency: 'USD',
  status: 'paid', livemode: false, createdAt: '2026-12-20T09:12:04Z', paidAt: '2026-12-20T09:13:31Z', stripeSessionId: 'cs_test_a1B2c3D4e5F6g7H8',
  paymentRef: 'pi_3QdemoA1B2C3D4E5', receiptUrl: 'https://pay.stripe.com/receipts/payment/CAcaFwoVYWNjdF9kZW1vX3JlY2VpcHQ', termsVersion: V, termsUrl: termsUrlFor(V, 'en'), ...o,
});

const user = { id: 'u_pro', email: 'pro.demo@vinomai.com', name: 'Layla Haddad', createdAt: '2026-11-02T18:40:00Z', deleted: false };
const signup: OrderEvidence['signup'] = [
  { source: 'signup_email', at: '2026-11-02T18:40:00Z', termsVersion: '2026-11-01', privacyVersion: '2026-11-01', text: signupConsentText('signup_email', 'en'), locale: 'en', ip: '203.0.113.24', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15' },
];

export const DEMO_EVIDENCE: OrderEvidence[] = [
  {
    order: base('00000000-0000-4000-8000-00000000d001', {}),
    user,
    consent: { at: '2026-12-20T09:12:04Z', checked: true, text: IMMEDIATE_ACCESS_TEXT.en, textVersion: IMMEDIATE_ACCESS_VERSION, locale: 'en', termsVersion: V, ip: '203.0.113.24', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15' },
    signup,
    documents: [{ id: 'doc_demo_1', kind: 'invoice', number: 'TEST-VIN-2026-000001', issuedAt: '2026-12-20T09:13:35Z', totalMinor: 2200, currency: 'USD', receiptUrl: 'https://pay.stripe.com/receipts/payment/CAcaFwoVYWNjdF9kZW1vX3JlY2VpcHQ' }],
    firstUse: { at: '2026-12-20T09:20:11Z', capturedAt: '2026-12-20T09:20:42Z', generationId: '3f1c2a9e-7b0d-4c55-9a1e-2b6d8f0c4e11', tool: 'image.create', model: 'flux-pro', credits: 12, recordedAt: '2026-12-20T09:20:43Z' },
    refunds: [],
  },
  {
    order: base('00000000-0000-4000-8000-00000000d002', {
      kind: 'subscription', planId: 'pro', interval: 'month', packId: null, credits: 1200, amountMinor: 2900, createdAt: '2026-12-20T11:02:40Z', paidAt: '2026-12-20T11:03:58Z',
      stripeSessionId: 'cs_test_b9C8d7E6f5G4h3I2', paymentRef: 'in_1QdemoInvoice01', receiptUrl: 'https://invoice.stripe.com/i/acct_demo/test_invoice_01', termsUrl: termsUrlFor(V, 'ar'),
    }),
    user,
    consent: { at: '2026-12-20T11:02:40Z', checked: true, text: IMMEDIATE_ACCESS_TEXT.ar, textVersion: IMMEDIATE_ACCESS_VERSION, locale: 'ar', termsVersion: V, ip: '198.51.100.7', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' },
    signup,
    documents: [{ id: 'doc_demo_2', kind: 'invoice', number: 'TEST-VIN-2026-000002', issuedAt: '2026-12-20T11:04:02Z', totalMinor: 2900, currency: 'USD', receiptUrl: 'https://invoice.stripe.com/i/acct_demo/test_invoice_01' }],
    firstUse: null,
    refunds: [],
  },
];

export const demoOrderList = (): OrderListRow[] =>
  DEMO_EVIDENCE.map((e) => ({
    id: e.order.id, userId: e.order.userId, email: e.user.email, kind: e.order.kind,
    product: e.order.kind === 'subscription' ? `${e.order.planId} · ${e.order.interval === 'year' ? 'yearly' : 'monthly'}` : `${e.order.packId} · ${e.order.credits.toLocaleString('en')} credits`,
    amountMinor: e.order.amountMinor, currency: e.order.currency, status: e.order.status, livemode: e.order.livemode, createdAt: e.order.createdAt, firstUsedAt: e.firstUse?.at ?? null,
  }));
