import { afterEach, describe, expect, it, vi } from 'vitest';
import { signWebhook, verifyWebhook, WebhookVerifyError } from '@/lib/server/email/webhook';
import { nextFromRedirect, planAuthEmails, sendEmailPayload } from '@/lib/server/email/auth-hook';
import { adminAlertContent, escapeHtml, renderLayout } from '@/lib/server/email/templates';
import { addressOf, replyToAddress, sendEmail } from '@/lib/server/email/resend';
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
    const brand = ['#F6F3EC', '#FFFFFF', '#EFEAE1', '#D9D2C5', '#0B0A0F', '#5E5866', '#FF4A1C', '#C2300A', '#8A5A00', '#B3123E'];
    for (const c of colours) expect(brand).toContain(c.toUpperCase());
    expect(html).toMatch(/bgcolor="#FF4A1C"[\s\S]*?color:#0B0A0F/);
    expect(html).toContain(`${SITE}/brand/vinom-mark-1024.png`);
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
    expect(sent).toMatchObject({ from: 'VINOM AI <hello@send.example>', to: ['a@example.com'], reply_to: 'hello@send.example', tags: [{ name: 'kind', value: 'sign_up' }] });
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
