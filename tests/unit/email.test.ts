import { afterEach, describe, expect, it, vi } from 'vitest';
import { signWebhook, verifyWebhook, WebhookVerifyError } from '@/lib/server/email/webhook';
import { nextFromRedirect, planAuthEmails, sendEmailPayload } from '@/lib/server/email/auth-hook';
import { adminAlertContent, authEmailContent, escapeHtml, renderLayout, type EmailContent, type EmailLocale } from '@/lib/server/email/templates';
import {
  creditNoteEmail,
  creditsExhaustedEmail,
  formatEmailDate,
  lowCreditsEmail,
  receiptEmail,
  renewalReminderEmail,
  trialEndingEmail,
  welcomeEmail,
} from '@/lib/server/email/billing-templates';
import { addressOf, replyToAddress, sendEmail, senderOf } from '@/lib/server/email/resend';
import { COMPANY, COMPANY_LINE } from '@/config/company';
import { NotConfiguredError } from '@/lib/env';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const SECRET = `v1,whsec_${Buffer.from('a-test-secret-of-some-length-123').toString('base64')}`;
const SITE = 'https://staging.example';
const headersOf = (h: Record<string, string>) => new Headers(h);

describe('Standard Webhooks signature (Supabase auth hook)', () => {
  const body = JSON.stringify({ hello: 'world' });
  const now = 1_800_000_000_000;
  const ts = String(now / 1000);
  const good = () => headersOf({ 'webhook-id': 'msg_1', 'webhook-timestamp': ts, 'webhook-signature': `v1,${signWebhook(SECRET, 'msg_1', ts, body)}` });

  it('accepts a correctly signed body', () => {
    expect(verifyWebhook(SECRET, good(), body, now).id).toBe('msg_1');
  });
  it('accepts when one of several signatures matches (secret rotation)', () => {
    const h = good();
    h.set('webhook-signature', `v1,AAAA ${h.get('webhook-signature')}`);
    expect(() => verifyWebhook(SECRET, h, body, now)).not.toThrow();
  });
  it('refuses a changed body, a wrong secret, missing headers and old timestamps', () => {
    expect(() => verifyWebhook(SECRET, good(), body + ' ', now)).toThrow(WebhookVerifyError);
    expect(() => verifyWebhook(`v1,whsec_${Buffer.from('another-secret').toString('base64')}`, good(), body, now)).toThrow(WebhookVerifyError);
    expect(() => verifyWebhook(SECRET, headersOf({ 'webhook-id': 'msg_1' }), body, now)).toThrow(WebhookVerifyError);
    expect(() => verifyWebhook(SECRET, good(), body, now + 6 * 60_000)).toThrow(/stale/);
    const v2 = good();
    v2.set('webhook-signature', (v2.get('webhook-signature') ?? '').replace('v1,', 'v2,'));
    expect(() => verifyWebhook(SECRET, v2, body, now)).toThrow(/bad_signature/);
  });
});

const payload = (type: string, extra: { user?: object; email_data?: object } = {}) =>
  sendEmailPayload.parse({
    user: { id: 'u1', email: 'old@example.com', user_metadata: { name: 'Layla', locale: 'ar' }, ...extra.user },
    email_data: {
      token: '123456',
      token_hash: 'hash_a',
      token_new: '',
      token_hash_new: '',
      redirect_to: `${SITE}/api/auth/callback?next=%2Fonboarding`,
      email_action_type: type,
      site_url: `${SITE}/auth/v1`,
      ...extra.email_data,
    },
  });

describe('auth emails from the hook payload', () => {
  it('reads `next` only from links back to this site', () => {
    expect(nextFromRedirect(`${SITE}/api/auth/callback?next=%2Far%2Freset-password`, SITE)).toBe('/ar/reset-password');
    expect(nextFromRedirect('https://evil.example/api/auth/callback?next=%2Fapp', SITE)).toBeNull();
    expect(nextFromRedirect(`${SITE}/api/auth/callback?next=%2F%2Fevil.example`, SITE)).toBeNull();
    expect(nextFromRedirect(`${SITE}/`, SITE)).toBeNull();
  });

  it('signup: one email with a token-hash link that works on any device', () => {
    const [m, ...rest] = planAuthEmails(payload('signup'), SITE);
    expect(rest).toHaveLength(0);
    expect(m.to).toBe('old@example.com');
    expect(m.locale).toBe('en'); // the page they signed up on had no /ar prefix
    expect(m.html).toContain(`${SITE}/api/auth/callback?token_hash=hash_a&amp;type=signup&amp;next=%2Fen%2Fonboarding`);
    expect(m.text).toContain(`${SITE}/api/auth/callback?token_hash=hash_a&type=signup&next=%2Fen%2Fonboarding`);
    expect(m.subject).toMatch(/Confirm/);
  });

  it('Arabic when the page was Arabic: RTL layout and Arabic copy', () => {
    const [m] = planAuthEmails(payload('recovery', { email_data: { redirect_to: `${SITE}/api/auth/callback?next=%2Far%2Freset-password` } }), SITE);
    expect(m.locale).toBe('ar');
    expect(m.html).toContain('dir="rtl"');
    expect(m.html).toContain('lang="ar"');
    expect(m.subject).toContain('كلمة المرور');
    expect(m.html).toContain('next=%2Far%2Freset-password');
  });

  it('falls back to the profile language, then signup metadata', () => {
    const p = payload('password_changed_notification', { email_data: { redirect_to: `${SITE}/` } });
    expect(planAuthEmails(p, SITE, 'en')[0].locale).toBe('en');
    expect(planAuthEmails(p, SITE, null)[0].locale).toBe('ar');
    expect(planAuthEmails(p, SITE, null)[0].html).toContain(`${SITE}/ar/app/settings/security`);
  });

  it('secure email change: two emails, with Supabase\'s reversed hash naming', () => {
    const p = payload('email_change', {
      user: { new_email: 'new@example.com' },
      email_data: { token_hash: 'for_new', token_hash_new: 'for_current', token_new: '654321', redirect_to: `${SITE}/api/auth/callback?next=%2Fapp%2Fsettings%2Faccount` },
    });
    const mails = planAuthEmails(p, SITE);
    expect(mails.map((m) => [m.kind, m.to])).toEqual([
      ['email_change_current', 'old@example.com'],
      ['email_change_new', 'new@example.com'],
    ]);
    expect(mails[0].text).toContain('token_hash=for_current&type=email_change');
    expect(mails[1].text).toContain('token_hash=for_new&type=email_change');
  });

  it('single email change (secure change off): one email to the new address', () => {
    const p = payload('email_change', { user: { new_email: 'new@example.com' }, email_data: { token_hash: 'only' } });
    const mails = planAuthEmails(p, SITE);
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toBe('new@example.com');
    expect(mails[0].text).toContain('token_hash=only&type=email_change');
  });

  it('email changed notice goes to the old address; reauthentication shows the code', () => {
    const changed = planAuthEmails(payload('email_changed_notification', { user: { email: 'new@example.com' }, email_data: { old_email: 'old@example.com' } }), SITE);
    expect(changed[0].to).toBe('old@example.com');
    const code = planAuthEmails(payload('reauthentication'), SITE)[0];
    expect(code.html).toContain('123456');
    expect(code.subject).toContain('123456');
  });

  it('unknown kinds send nothing', () => {
    expect(planAuthEmails(payload('something_new'), SITE)).toEqual([]);
  });

  it('escapes everything that comes from users', () => {
    const [m] = planAuthEmails(payload('signup', { user: { user_metadata: { name: '<img src=x onerror=alert(1)>' } } }), SITE);
    expect(m.html).not.toContain('<img src=x');
    expect(m.html).toContain('&lt;img src=x');
    expect(escapeHtml(`"'&<>`)).toBe('&quot;&#39;&amp;&lt;&gt;');
  });
});

describe('layout and admin alerts', () => {
  it('uses only brand colours and keeps text on ember as ink', () => {
    const { html } = renderLayout('en', SITE, { subject: 's', preheader: 'p', heading: 'h', paragraphs: ['x'], button: { label: 'Go', url: `${SITE}/x` } });
    const colours = new Set(html.match(/#[0-9A-Fa-f]{6}\b/g));
    const brand = [
      // light (Bone)
      '#F3EFE6', '#F6F3EC', '#FFFFFF', '#D9D2C5', '#0B0A0F', '#5E5866', '#FF4A1C', '#C2300A', '#FFE3D9', '#8A5A00', '#B3123E',
      // dark (Night)
      '#141219', '#1D1A24', '#2E2A36', '#A39DAE', '#FF7A55', '#3A1810',
    ];
    for (const c of colours) expect(brand).toContain(c.toUpperCase());
    expect(html).toMatch(/class="v-btn-td" align="center" bgcolor="#FF4A1C"[\s\S]*?color:#0B0A0F/);
    expect(html).toContain(`${SITE}/brand/vinom-mark-1024.png`);
    expect(html).toContain('alt="VINOM"');
  });

  it('works in Outlook and in dark mode: VML button, ghost table, colour-scheme metas, dark rules', () => {
    const { html } = renderLayout('en', SITE, { subject: 's', preheader: 'Preview line', heading: 'h', paragraphs: ['x'], button: { label: 'Go', url: `${SITE}/x` } });
    expect(html).toContain('<v:roundrect');
    expect(html).toContain(`href="${SITE}/x"`);
    expect(html).toContain('<!--[if mso]><table role="presentation" width="600"');
    expect(html).toContain('max-width:600px');
    expect(html).toContain('<meta name="color-scheme" content="light dark">');
    expect(html).toContain('<meta name="supported-color-schemes" content="light dark">');
    expect(html).toContain('@media (prefers-color-scheme:dark)');
    expect(html).toContain('[data-ogsc]');
    expect(html).toContain('[data-ogsb]');
    expect(html).toMatch(/<div style="display:none;[^"]*">Preview line/);
  });

  it('admin digest: critical first in the subject, one line per alert', () => {
    const c = adminAlertContent('en', [
      { kind: 'spend_cap_reached', severity: 'critical', title: 'Daily provider spend cap reached', created_at: '2026-12-18T10:00:00Z' },
      { kind: 'webhook_failed', severity: 'warning', title: 'Webhook <b>failed</b>', created_at: '2026-12-18T10:05:00Z' },
    ], `${SITE}/admin`);
    expect(c.subject).toMatch(/^\[Critical\] 2 new admin alerts/);
    expect(c.items).toHaveLength(2);
    expect(c.items![1].html).toContain('Webhook &lt;b&gt;failed&lt;/b&gt;');
    const ar = adminAlertContent('ar', [{ kind: 'x', severity: 'warning', title: 't', created_at: '2026-12-18T10:00:00Z' }], `${SITE}/ar/admin`);
    expect(ar.heading).toContain('تنبيه');
  });
});

// ---------------------------------------------------------------------------------------- every kind of email

const SITE2 = 'https://vinomai.com';
/** What a reader sees: tags dropped, entities decoded. */
const visibleText = (html: string) =>
  html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const consentAt = '2026-12-18T09:30:00Z';

function allEmails(l: EmailLocale): Record<string, EmailContent> {
  const name = 'Sam';
  return {
    signup: authEmailContent('signup', l, { name, email: 'sam@example.com', url: `${SITE2}/api/auth/callback?token_hash=x&type=signup` }),
    recovery: authEmailContent('recovery', l, { name, email: 'sam@example.com', url: `${SITE2}/api/auth/callback?token_hash=x&type=recovery` }),
    reauthentication: authEmailContent('reauthentication', l, { email: 'sam@example.com', code: '123456' }),
    password_changed: authEmailContent('password_changed_notification', l, { email: 'sam@example.com', url: `${SITE2}/${l}/app/settings/security` }),
    welcome: welcomeEmail(l, { name, appUrl: `${SITE2}/${l}/app` }),
    receipt: receiptEmail(l, {
      name,
      kind: 'credits',
      description: { en: '1,000 credits', ar: '1,000 رصيد' },
      amountText: '£12.00',
      recordNumber: 'VIN-2026-000123',
      paidAt: '2026-12-18T09:31:00Z',
      recordUrl: `${SITE2}/${l}/app/settings/billing#invoices`,
      stripeReceiptUrl: 'https://pay.stripe.com/receipts/payment/test_abc',
      immediateAccessConsent: { at: consentAt },
      terms: { version: '2026-12-20', url: `${SITE2}/${l}/legal/terms/v/2026-12-20` },
    }),
    receipt_subscription: receiptEmail(l, {
      name,
      kind: 'subscription',
      description: { en: 'Pro plan, monthly', ar: 'خطة Pro، شهري' },
      amountText: '£19.00',
      recordNumber: 'VIN-2026-000124',
      paidAt: '2026-12-18T09:31:00Z',
      recordUrl: `${SITE2}/${l}/app/settings/billing#invoices`,
    }),
    renewal_reminder: renewalReminderEmail(l, { name, planName: 'Pro', amountText: '£190.00', renewsOn: '2027-01-15', interval: 'yearly', manageUrl: `${SITE2}/${l}/app/settings/billing` }),
    trial_ending: trialEndingEmail(l, { name, planName: 'Pro', amountText: '£19.00', chargesOn: '2026-12-27', manageUrl: `${SITE2}/${l}/app/settings/billing` }),
    low_credits: lowCreditsEmail(l, { name, balance: 40, topUpUrl: `${SITE2}/${l}/app/credits` }),
    credits_exhausted: creditsExhaustedEmail(l, { name, topUpUrl: `${SITE2}/${l}/app/credits` }),
    credit_note: creditNoteEmail(l, { name, creditNoteNumber: 'CN-2026-000007', invoiceNumber: 'VIN-2026-000123', amountText: '£12.00', url: `${SITE2}/${l}/app/billing/credit-notes/CN-2026-000007` }),
    admin: adminAlertContent(l, [{ kind: 'x', severity: 'critical', title: 'Spend cap', created_at: '2026-12-18T10:00:00Z' }], `${SITE2}/${l}/admin`),
  };
}

describe('one footer on every email', () => {
  for (const l of ['en', 'ar'] as const) {
    it(`${l}: company line, terms, privacy and support address, no unsubscribe, no VAT`, () => {
      for (const [kind, content] of Object.entries(allEmails(l))) {
        const m = renderLayout(l, SITE2, content);
        const ctx = `${l}/${kind}`;
        expect(visibleText(m.html), ctx).toContain(COMPANY_LINE[l]);
        expect(m.text, ctx).toContain(COMPANY_LINE[l]);
        expect(m.html, ctx).toContain(`href="${SITE2}/${l}/legal/terms"`);
        expect(m.html, ctx).toContain(`href="${SITE2}/${l}/legal/privacy"`);
        expect(m.html, ctx).toContain(`href="mailto:${COMPANY.email.support}"`);
        expect(m.text, ctx).toContain(COMPANY.email.support);
        // account, billing and admin emails never carry an unsubscribe link or header
        expect(m.html, ctx).not.toMatch(/unsubscribe/i);
        expect(m.html, ctx).not.toContain('إلغاء الاشتراك');
        expect(m.text, ctx).not.toMatch(/unsubscribe/i);
        expect(m.headers, ctx).toBeUndefined();
        // no VAT anywhere
        for (const s of [m.subject, m.html, m.text]) {
          expect(s, ctx).not.toMatch(/\bVAT\b/i);
          expect(s, ctx).not.toContain('ضريبة');
        }
        expect(m.html, ctx).toContain(`lang="${l}"`);
        expect(m.html, ctx).toContain(`dir="${l === 'ar' ? 'rtl' : 'ltr'}"`);
      }
    });
  }

  it('Arabic emails are right-to-left, right-aligned, with an Arabic font stack', () => {
    const m = renderLayout('ar', SITE2, allEmails('ar').receipt);
    expect(m.html).toContain('<html lang="ar" dir="rtl"');
    expect(m.html).toContain('text-align:right');
    expect(m.html).not.toMatch(/<p [^>]*text-align:left/);
    expect(m.html).toContain("'IBM Plex Sans Arabic', Tahoma");
    // dates use Western digits
    expect(m.html).toContain('18 ديسمبر 2026');
  });

  it('marketing emails, and only those, get an unsubscribe link and List-Unsubscribe header', () => {
    const unsub = `${SITE2}/en/unsubscribe?t=abc`;
    const base: EmailContent = { subject: 'News', preheader: 'p', heading: 'h', paragraphs: ['x'] };
    const en = renderLayout('en', SITE2, { ...base, marketing: { unsubscribeUrl: unsub } });
    expect(en.html).toContain(`href="${escapeHtml(unsub)}"`);
    expect(en.html).toContain('>Unsubscribe</a>');
    expect(en.text).toContain(`Unsubscribe: ${unsub}`);
    expect(en.headers).toEqual({ 'List-Unsubscribe': `<${unsub}>` });
    const ar = renderLayout('ar', SITE2, { ...base, marketing: { unsubscribeUrl: unsub, oneClick: true } });
    expect(ar.html).toContain('>إلغاء الاشتراك</a>');
    expect(ar.headers).toEqual({ 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' });
    expect(renderLayout('en', SITE2, base).headers).toBeUndefined();
  });
});

describe('billing emails', () => {
  it('order confirmation repeats the immediate-access sentence, amount, pack and the versioned Terms link, in both languages', () => {
    const en = renderLayout('en', SITE2, allEmails('en').receipt);
    const date = formatEmailDate('en', consentAt);
    expect(date).toBe('18 December 2026');
    expect(en.text).toContain('You asked for the service to start immediately. You can get a full refund within 14 days if you have not used any credits.');
    expect(en.text).toContain(`(Confirmed on ${date}.)`);
    expect(en.text).toContain('£12.00');
    expect(en.text).toContain('1,000 credits');
    expect(en.text).toContain(`${SITE2}/en/legal/terms/v/2026-12-20`);
    expect(en.html).toContain(`href="${SITE2}/en/legal/terms/v/2026-12-20"`);
    expect(en.text).toContain('https://pay.stripe.com/receipts/payment/test_abc');
    expect(en.text).toMatch(/merchant of record/);
    expect(en.subject).toContain('order');
    expect(en.text).toMatch(/PDF/);
    const ar = renderLayout('ar', SITE2, allEmails('ar').receipt);
    expect(ar.text).toContain('طلبت بدء الخدمة فوراً. يمكنك استرداد المبلغ كاملاً خلال 14 يوماً إذا لم تستخدم أي رصيد.');
    expect(ar.text).toContain('(تم التأكيد في 18 ديسمبر 2026.)');
    expect(ar.text).toContain('£12.00');
    expect(ar.text).toContain('1,000 رصيد');
    expect(ar.text).toContain(`${SITE2}/ar/legal/terms/v/2026-12-20`);
    expect(ar.html).toContain(`href="${SITE2}/ar/legal/terms/v/2026-12-20"`);
    expect(ar.text).toContain('PDF');
  });

  it('receipt without consent says nothing about the right to cancel', () => {
    const m = renderLayout('en', SITE2, allEmails('en').receipt_subscription);
    expect(m.text).not.toContain('right to cancel');
    expect(m.text).toContain('£19.00');
    expect(m.text).toContain('VIN-2026-000124');
  });

  it('renewal reminder: price, date and how to cancel', () => {
    const en = renderLayout('en', SITE2, allEmails('en').renewal_reminder).text;
    expect(en).toContain('£190.00');
    expect(en).toContain('15 January 2027');
    expect(en).toMatch(/Account\s→\sBilling/);
    expect(en).toMatch(/yearly/i);
    const ar = renderLayout('ar', SITE2, allEmails('ar').renewal_reminder).text;
    expect(ar).toContain('15 يناير 2027');
    expect(ar).toMatch(/الحساب\s←\sالفوترة/);
  });

  it('escapes names in billing emails', () => {
    const m = renderLayout('en', SITE2, welcomeEmail('en', { name: '<script>x</script>', appUrl: SITE2 }));
    expect(m.html).not.toContain('<script>x');
    expect(m.html).toContain('&lt;script&gt;x');
  });
});

describe('Resend client', () => {
  it('refuses to send without its keys (never a silent no-op)', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    vi.stubEnv('EMAIL_FROM', '');
    await expect(sendEmail({ to: 'a@example.com', subject: 's', html: 'h', text: 't' })).rejects.toBeInstanceOf(NotConfiguredError);
  });

  it('posts to Resend with the key, sender and idempotency key', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test_dummy');
    vi.stubEnv('EMAIL_FROM', 'VINOM AI <hello@send.example>');
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'email_1' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(sendEmail({ to: 'a@example.com', subject: 's', html: 'h', text: 't', idempotencyKey: 'k1', tags: { kind: 'sign up' } })).resolves.toEqual({ id: 'email_1' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    const h = init.headers as Record<string, string>;
    expect(h.authorization).toBe('Bearer re_test_dummy');
    expect(h['idempotency-key']).toBe('k1');
    const sent = JSON.parse(String(init.body));
    expect(sent).toMatchObject({ from: 'VINOM <hello@send.example>', to: ['a@example.com'], reply_to: 'hello@send.example', tags: [{ name: 'kind', value: 'sign_up' }] });
    expect(sent).not.toHaveProperty('attachments');
    expect(sent).not.toHaveProperty('headers');
  });

  it('sender name is always VINOM, with the address from EMAIL_FROM unchanged', async () => {
    expect(senderOf('VINOM AI <info@vinomai.com>')).toBe('VINOM <info@vinomai.com>');
    expect(senderOf('info@vinomai.com')).toBe('VINOM <info@vinomai.com>');
    vi.stubEnv('RESEND_API_KEY', 're_test_dummy');
    vi.stubEnv('EMAIL_FROM', 'billing@mail.example');
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'email_2' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await sendEmail({ to: 'a@example.com', subject: 's', html: 'h', text: 't' });
    const sent = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(sent.from).toBe('VINOM <billing@mail.example>');
    expect(sent.reply_to).toBe('billing@mail.example');
  });

  it('sends attachments as base64 and passes extra headers (List-Unsubscribe)', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test_dummy');
    vi.stubEnv('EMAIL_FROM', 'VINOM <info@vinomai.com>');
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'email_3' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const pdf = new TextEncoder().encode('%PDF-1.7 test');
    await sendEmail({
      to: 'a@example.com',
      subject: 's',
      html: 'h',
      text: 't',
      attachments: [{ filename: 'VIN-2026-000123.pdf', content: pdf, contentType: 'application/pdf' }],
      headers: { 'List-Unsubscribe': '<https://vinomai.com/u?t=1>' },
    });
    const sent = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(sent.attachments).toEqual([{ filename: 'VIN-2026-000123.pdf', content: Buffer.from(pdf).toString('base64'), content_type: 'application/pdf' }]);
    expect(Buffer.from(sent.attachments[0].content, 'base64').toString()).toBe('%PDF-1.7 test');
    expect(sent.headers).toEqual({ 'List-Unsubscribe': '<https://vinomai.com/u?t=1>' });
  });

  it('replies go to EMAIL_REPLY_TO when set, else to the sender', () => {
    expect(addressOf('VINOM AI <info@vinomai.com>')).toBe('info@vinomai.com');
    expect(addressOf('info@vinomai.com')).toBe('info@vinomai.com');
    expect(replyToAddress('VINOM AI <info@vinomai.com>')).toBe('info@vinomai.com');
    vi.stubEnv('EMAIL_REPLY_TO', 'support@example.com');
    expect(replyToAddress('VINOM AI <info@vinomai.com>')).toBe('support@example.com');
  });

  it('turns a Resend refusal into an error', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test_dummy');
    vi.stubEnv('EMAIL_FROM', 'x@example.com');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ name: 'validation_error', message: 'bad' }), { status: 422 })));
    await expect(sendEmail({ to: 'a@example.com', subject: 's', html: 'h', text: 't' })).rejects.toThrow('validation_error');
  });
});
