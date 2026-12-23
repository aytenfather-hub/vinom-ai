import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formEncode, paymentsState, verifyStripeSignature } from '@/lib/server/billing/stripe';
import { CHECKOUT_CONSENT, checkoutConsentText, nextRenewal, packProduct, planProduct } from '@/lib/server/billing/catalog';
import { yearlyMonthIndex } from '@/lib/server/billing/reminders';
import en from '@/messages/en/credits.json';
import ar from '@/messages/ar/credits.json';

vi.mock('@/lib/supabase/admin', () => ({ createServiceClient: () => { throw new Error('no db in unit tests'); } }));

const sign = (body: string, secret: string, t: number) => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;

describe('Stripe webhook signature', () => {
  const secret = 'whsec_test_secret';
  const body = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed' });
  const now = 1_800_000_000;
  it('accepts a correct signature inside the 5-minute window', () => {
    expect(verifyStripeSignature(body, sign(body, secret, now), secret, now + 60)).toBe(true);
  });
  it('rejects a changed body, a wrong secret, an old timestamp or no header', () => {
    expect(verifyStripeSignature(body + ' ', sign(body, secret, now), secret, now)).toBe(false);
    expect(verifyStripeSignature(body, sign(body, 'whsec_other', now), secret, now)).toBe(false);
    expect(verifyStripeSignature(body, sign(body, secret, now), secret, now + 301)).toBe(false);
    expect(verifyStripeSignature(body, null, secret, now)).toBe(false);
    expect(verifyStripeSignature(body, 't=abc,v1=zz', secret, now)).toBe(false);
  });
  it('accepts when one of several v1 signatures matches (secret rotation)', () => {
    const good = sign(body, secret, now);
    expect(verifyStripeSignature(body, `${good},v1=${'0'.repeat(64)}`, secret, now)).toBe(true);
  });
});

describe('Stripe form encoding', () => {
  it('encodes nested objects and arrays the way Stripe expects', () => {
    const s = formEncode({ mode: 'payment', line_items: [{ quantity: 1, price_data: { unit_amount: 500, product_data: { name: 'A & B' } } }], skip: undefined, metadata: { order_id: 'x' } });
    expect(decodeURIComponent(s)).toBe('mode=payment&line_items[0][quantity]=1&line_items[0][price_data][unit_amount]=500&line_items[0][price_data][product_data][name]=A & B&metadata[order_id]=x');
  });
});

describe('server pricing', () => {
  it('prices packs from config (credits include the bonus)', () => {
    expect(packProduct('pack-500')).toMatchObject({ kind: 'credits', credits: 525, amountMinor: 2200 });
    expect(packProduct('pack-nope')).toBeNull();
  });
  it('prices plans: monthly per month, yearly as 12 × the yearly monthly price', () => {
    expect(planProduct('pro', 'month')).toMatchObject({ amountMinor: 2900, monthlyCredits: 1200 });
    expect(planProduct('pro', 'year')).toMatchObject({ amountMinor: 23 * 12 * 100 });
    expect(planProduct('free', 'month')).toBeNull();
    expect(planProduct('admin', 'month')).toBeNull();
  });
  it('next renewal is one month or one year ahead', () => {
    const from = new Date('2026-12-20T10:00:00Z');
    expect(nextRenewal('month', from).toISOString().slice(0, 10)).toBe('2027-01-20');
    expect(nextRenewal('year', from).toISOString().slice(0, 10)).toBe('2027-12-20');
  });
});

describe('checkout agreement (one box)', () => {
  it('the words shown are exactly the words stored with the order', () => {
    expect(en.checkout.agreement).toEqual(CHECKOUT_CONSENT.en);
    expect(ar.checkout.agreement).toEqual(CHECKOUT_CONSENT.ar);
  });
  it('subscriptions: policies + renewal + immediate access + AI + acceptable use; credit packs: no renewal line', () => {
    const sub = checkoutConsentText('ar', 'subscription');
    expect(sub.split('\n')).toEqual([
      'أوافق على شروط الخدمة وسياسة الاسترداد وسياسة الخصوصية وسياسة الاستخدام المقبول، وأفهم أن:',
      '• الاشتراك يتجدد ويُخصم تلقائياً في نهاية كل فترة حتى ألغيه، والإلغاء يوقف التجديد القادم فقط.',
      '• أطلب بدء الخدمة فوراً، ولا يُسترد المبلغ بعد استخدام أي رصيد، إلا وفق سياسة الاسترداد (14\u00A0يوماً).',
      '• المحتوى مُولَّد بالذكاء الاصطناعي وقد يكون غير دقيق أو يحتوي أخطاء، وأنا المسؤول عن مراجعته واستخدامه.',
      '• ألتزم بعدم إنشاء محتوى مخالف لسياسة الاستخدام.',
    ]);
    const pack = checkoutConsentText('en', 'credits');
    expect(pack).not.toContain('renews');
    expect(pack.split('\n')).toHaveLength(4);
    expect(checkoutConsentText('en', 'subscription')).toContain('renews and is charged automatically');
    for (const l of ['en', 'ar'] as const) for (const k of ['credits', 'subscription'] as const) expect(checkoutConsentText(l, k).length).toBeLessThan(1000);
  });
  it('mentions the 14-day rule in both languages, and never VAT', () => {
    expect(CHECKOUT_CONSENT.en.immediate).toContain('14 days');
    expect(CHECKOUT_CONSENT.ar.immediate).toContain('14');
    expect(JSON.stringify([en.checkout, ar.checkout])).not.toMatch(/VAT|ضريبة/);
  });
});

describe('payments gate', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('is closed without a key', () => {
    vi.stubEnv('STRIPE_SECRET_KEY', '');
    expect(paymentsState(true)).toMatchObject({ open: false, reason: 'not_configured' });
  });
  it('switch off + TEST key: test mode for admins only, whatever APP_ENV says (live site safe for visitors)', () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'rk_test_x');
    for (const env of ['production', 'staging', 'preview', '']) {
      vi.stubEnv('APP_ENV', env);
      expect(paymentsState(false)).toEqual({ open: false, livemode: false, reason: 'admin_only' });
      expect(paymentsState(false, { admin: false })).toMatchObject({ open: false, reason: 'admin_only' });
      expect(paymentsState(false, { admin: true })).toEqual({ open: true, livemode: false });
    }
  });
  it('switch off + LIVE key: real payments for admins only (the owner test payment), closed for customers', () => {
    for (const key of ['sk_live_x', 'rk_live_x']) {
      vi.stubEnv('STRIPE_SECRET_KEY', key);
      vi.stubEnv('APP_ENV', 'production');
      expect(paymentsState(false, { admin: true })).toEqual({ open: true, livemode: true });
      expect(paymentsState(false)).toEqual({ open: false, livemode: true, reason: 'admin_only' });
      expect(paymentsState(false, { admin: false })).toEqual({ open: false, livemode: true, reason: 'admin_only' });
    }
  });
  it('switch on: open for everyone, live or test as the key says', () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_live_x');
    expect(paymentsState(true)).toEqual({ open: true, livemode: true });
    vi.stubEnv('STRIPE_SECRET_KEY', 'rk_test_x');
    expect(paymentsState(true)).toEqual({ open: true, livemode: false });
  });
});

describe('yearly plans get credits month by month', () => {
  const end = new Date('2027-12-20T00:00:00Z');
  it('month 0 right after purchase, month 5 half-way, -1 outside the period', () => {
    expect(yearlyMonthIndex(end, new Date('2026-12-21T00:00:00Z'))).toBe(0);
    expect(yearlyMonthIndex(end, new Date('2027-01-20T00:00:01Z'))).toBe(1);
    expect(yearlyMonthIndex(end, new Date('2027-06-01T00:00:00Z'))).toBe(5);
    expect(yearlyMonthIndex(end, new Date('2027-12-19T00:00:00Z'))).toBe(11);
    expect(yearlyMonthIndex(end, new Date('2027-12-21T00:00:00Z'))).toBe(-1);
  });
});
