import { afterEach, describe, expect, it, vi } from 'vitest';
import { dataMode } from '@/lib/env';
import { authCallbackUrl, safePath } from '@/lib/server/auth/links';

afterEach(() => vi.unstubAllEnvs());

describe('safePath (post-auth redirect target)', () => {
  it('keeps same-origin paths', () => {
    expect(safePath('/ar/app', '/app')).toBe('/ar/app');
    expect(safePath('/reset-password', '/app')).toBe('/reset-password');
  });
  it('refuses anything that could leave the site', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '', null, undefined, `/${'a'.repeat(600)}`]) {
      expect(safePath(bad as string, '/app')).toBe('/app');
    }
  });
  it('builds the callback link on this site only', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://staging.example/');
    expect(authCallbackUrl('//evil.example')).toBe('https://staging.example/api/auth/callback?next=%2Fapp');
    expect(authCallbackUrl('/ar/onboarding')).toBe('https://staging.example/api/auth/callback?next=%2Far%2Fonboarding');
  });
});

describe('dataMode', () => {
  it('demo flag wins', () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', 'true');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_x');
    expect(dataMode()).toBe('demo');
  });
  it('Supabase settings switch to real data', () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', 'false');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_x');
    expect(dataMode()).toBe('supabase');
  });
  it('a production build never falls back to mock data', () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect(dataMode()).toBe('supabase');
    vi.stubEnv('NODE_ENV', 'development');
    expect(dataMode()).toBe('demo');
  });
});

describe('rateLimit without the server key', () => {
  it('refuses in production as "not set up", never as allowed', async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', 'false');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
    vi.stubEnv('SUPABASE_SECRET_KEY', '');
    const { rateLimit } = await import('@/lib/server/rate-limit');
    const { NotConfiguredError } = await import('@/lib/env');
    await expect(rateLimit('login:ip', '1.2.3.4')).rejects.toBeInstanceOf(NotConfiguredError);
  });
  it('falls back to memory in development', async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', 'false');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
    vi.stubEnv('SUPABASE_SECRET_KEY', '');
    const { rateLimit } = await import('@/lib/server/rate-limit');
    expect(await rateLimit('verify:email', 'a@b.co')).toBe(true);
    expect(await rateLimit('verify:email', 'a@b.co')).toBe(false);
  });
});

describe('describeDevice (signed-in devices list)', async () => {
  const { describeDevice } = await import('@/lib/server/auth/devices');
  it('names common browsers and systems', () => {
    expect(describeDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36')).toBe('Chrome · macOS');
    expect(describeDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')).toBe('Safari · iPhone');
    expect(describeDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0')).toBe('Edge · Windows');
    expect(describeDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36')).toBe('Chrome · Android');
    expect(describeDevice('node')).toBe('App / script');
    expect(describeDevice(null)).toBe('Unknown device');
  });
});
