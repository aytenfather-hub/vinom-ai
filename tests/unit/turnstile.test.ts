import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { verifyTurnstile, turnstileOn } = await import('@/lib/server/security/turnstile');

const reply = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('verifyTurnstile', () => {
  afterEach(() => { delete process.env.TURNSTILE_SECRET_KEY; });

  it('is off (passes) until the secret is set', async () => {
    expect(turnstileOn()).toBe(false);
    expect(await verifyTurnstile(undefined, '1.2.3.4')).toBe(true);
  });

  it('once on: a missing token fails without calling Cloudflare', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'test-secret';
    const f = reply({ success: true });
    expect(await verifyTurnstile(undefined, '1.2.3.4', f)).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it('passes a good token, fails a rejected one', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'test-secret';
    expect(await verifyTurnstile('tok', '1.2.3.4', reply({ success: true }))).toBe(true);
    expect(await verifyTurnstile('tok', '1.2.3.4', reply({ success: false, 'error-codes': ['invalid-input-response'] }))).toBe(false);
  });

  it('sends the secret, token and IP to siteverify', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'test-secret';
    const f = reply({ success: true });
    await verifyTurnstile('tok', '9.9.9.9', f);
    const [url, init] = (f as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0];
    expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    const body = init.body as URLSearchParams;
    expect(body.get('secret')).toBe('test-secret');
    expect(body.get('response')).toBe('tok');
    expect(body.get('remoteip')).toBe('9.9.9.9');
  });

  it('lets the sign-up through when Cloudflare cannot be reached', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'test-secret';
    const down = vi.fn(async () => { throw new Error('network'); }) as unknown as typeof fetch;
    expect(await verifyTurnstile('tok', '1.2.3.4', down)).toBe(true);
    expect(await verifyTurnstile('tok', '1.2.3.4', reply({}, 500))).toBe(true);
  });
});
