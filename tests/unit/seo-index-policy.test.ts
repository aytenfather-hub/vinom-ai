import { describe, expect, it } from 'vitest';
import { isIndexableHost, originFor } from '@/lib/seo/index-policy';

describe('index policy', () => {
  it('opens only vinomai.com', () => {
    expect(isIndexableHost('vinomai.com')).toBe(true);
    expect(isIndexableHost('www.vinomai.com:443')).toBe(true);
    expect(isIndexableHost('poetic-lemonchiffon-rail-50.hostingersite.com')).toBe(false);
    expect(isIndexableHost('vinomai.com.evil.net')).toBe(false);
    expect(isIndexableHost(null)).toBe(false);
  });
  it('canonical origin is https://vinomai.com in production', () => {
    expect(originFor('www.vinomai.com')).toBe('https://vinomai.com');
    expect(originFor('staging.example')).toBe('https://staging.example');
  });
});

import { canonicalLinkHeader } from '@/lib/seo/index-policy';
describe('canonicalLinkHeader', () => {
  it('points every locale page at vinomai.com with hreflang twins', () => {
    const h = canonicalLinkHeader('/ar/pricing')!;
    expect(h).toContain('<https://vinomai.com/ar/pricing>; rel="canonical"');
    expect(h).toContain('<https://vinomai.com/en/pricing>; rel="alternate"; hreflang="en"');
    expect(h).toContain('hreflang="x-default"');
  });
  it('home has no trailing slash; non-locale paths get none', () => {
    expect(canonicalLinkHeader('/en')).toContain('<https://vinomai.com/en>; rel="canonical"');
    expect(canonicalLinkHeader('/en/')).toContain('<https://vinomai.com/en>; rel="canonical"');
    expect(canonicalLinkHeader('/u/layla')).toBeNull();
  });
});
