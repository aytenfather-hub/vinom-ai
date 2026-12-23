import { describe, expect, it, vi } from 'vitest';

let host = '';
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host }) }));

describe('robots.txt', () => {
  it('closes staging to every crawler', async () => {
    host = 'poetic-lemonchiffon-rail-50.hostingersite.com';
    const robots = (await import('@/app/robots')).default;
    const r = await robots();
    expect(r.rules).toEqual([{ userAgent: '*', disallow: '/' }]);
    expect(r.sitemap).toBeUndefined();
  });
  it('opens vinomai.com with the sitemap', async () => {
    host = 'vinomai.com';
    const robots = (await import('@/app/robots')).default;
    const r = await robots();
    const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rule.allow).toEqual(['/', '/llms.txt', '/pricing.md']);
    expect(rule.disallow).toContain('/api/');
    expect(r.sitemap).toBe('https://vinomai.com/sitemap.xml');
  });
});
