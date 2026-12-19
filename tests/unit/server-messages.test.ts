import { describe, expect, it } from 'vitest';
import { localizeServerMessage } from '@/lib/api/server-messages';
import { isOpenEnded } from '@/lib/utils';

describe('server messages in the page language', () => {
  it('Arabic page: known message → Arabic', () => {
    expect(localizeServerMessage('Input media not found.', 'ar')).toMatch(/مكتبتك/);
    expect(localizeServerMessage('Duration: 5, 10 seconds.', 'ar')).toBe('المدة: 5, 10 ثانية.');
  });
  it('English page and unknown text stay as sent', () => {
    expect(localizeServerMessage('Input media not found.', 'en')).toBe('Input media not found.');
    expect(localizeServerMessage('Some new error', 'ar')).toBe('Some new error');
  });
});

describe('open-ended subscription dates', () => {
  it('100 years ahead is "no end date", next month is a real date', () => {
    expect(isOpenEnded(new Date(Date.now() + 100 * 365 * 864e5).toISOString())).toBe(true);
    expect(isOpenEnded(new Date(Date.now() + 30 * 864e5).toISOString())).toBe(false);
    expect(isOpenEnded(null)).toBe(false);
  });
});
