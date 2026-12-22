import { describe, expect, it } from 'vitest';
import { decodeAttribution, encodeAttribution, parseAttribution, sanitizeAttribution, splitSource } from '@/lib/attribution';

describe('sign-up source (UTM / referrer)', () => {
  it('reads UTM tags, cleaned and lower case', () => {
    const a = parseAttribution('?utm_source=TikTok&utm_medium=Social&utm_campaign=Launch 2027&utm_content=bio<script>', '', 'vinomai.com', '/ar/pricing');
    expect(a).toEqual({ source: 'tiktok', medium: 'social', campaign: 'launch_2027', content: 'bioscript', landing: '/pricing' });
  });
  it('falls back to the referring site, mapped to the same names', () => {
    expect(parseAttribution('', 'https://l.instagram.com/?u=x', 'vinomai.com').source).toBe('instagram');
    expect(parseAttribution('', 'https://t.co/abc', 'vinomai.com')).toMatchObject({ source: 'x', medium: 'social', referrer: 't.co' });
    expect(parseAttribution('', 'https://www.google.com/', 'vinomai.com')).toMatchObject({ source: 'google', medium: 'organic' });
    expect(parseAttribution('', 'https://blog.example.org/post', 'vinomai.com').source).toBe('blog.example.org');
  });
  it('own site and staging are not a source', () => {
    expect(parseAttribution('', 'https://vinomai.com/ar', 'www.vinomai.com').source).toBe('direct');
    expect(parseAttribution('', 'https://open-deepskyblue-dolphin-04.hostingersite.com/', 'x.hostingersite.com').source).toBe('direct');
  });
  it('the server keeps only known, cleaned fields', () => {
    expect(sanitizeAttribution({ source: 'TikTok', campaign: 'a'.repeat(200), evil: 'x', landing: 'https://evil' })).toEqual({ source: 'tiktok', campaign: 'a'.repeat(64) });
    expect(sanitizeAttribution({})).toBeNull();
    expect(sanitizeAttribution('tiktok')).toBeNull();
  });
  it('OAuth round trip inside `next`, removed before the redirect', () => {
    const a = { source: 'instagram', medium: 'paid', campaign: 'launch', landing: '/pricing' };
    const next = `/ar/app?vsrc=${encodeURIComponent(encodeAttribution(a))}&tab=1`;
    const { path, src } = splitSource(next);
    expect(path).toBe('/ar/app?tab=1');
    expect(decodeAttribution(src)).toEqual(a);
    expect(splitSource('/en/onboarding')).toEqual({ path: '/en/onboarding', src: null });
  });
});
