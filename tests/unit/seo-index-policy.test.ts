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
