import { describe, expect, it } from 'vitest';
import { reviewPromptAllowed, REVIEW_PROMPT_DAYS } from '@/config/reviews';

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 25);
describe('"rate VINOM" window', () => {
  it('first success: yes; never after a review; never with no success', () => {
    expect(reviewPromptAllowed({ reviewed: false, successes: 1, now, weekly: true })).toBe(true);
    expect(reviewPromptAllowed({ reviewed: true, successes: 50, now, weekly: true })).toBe(false);
    expect(reviewPromptAllowed({ reviewed: false, successes: 0, now, weekly: true })).toBe(false);
  });
  it('after "Later": not again within 7 days, however many generations', () => {
    expect(REVIEW_PROMPT_DAYS).toBe(7);
    expect(reviewPromptAllowed({ reviewed: false, successes: 40, lastCount: 1, lastAt: now - 6 * DAY, now, weekly: true })).toBe(false);
    expect(reviewPromptAllowed({ reviewed: false, successes: 40, lastCount: 1, lastAt: now - 7 * DAY - 1, now, weekly: true })).toBe(true);
    // still needs 5 new successes after 7 days
    expect(reviewPromptAllowed({ reviewed: false, successes: 4, lastCount: 1, lastAt: now - 30 * DAY, now, weekly: true })).toBe(false);
  });
  it('switch off → the earlier rule (every 5 successes)', () => {
    expect(reviewPromptAllowed({ reviewed: false, successes: 6, lastCount: 1, lastAt: now - DAY, now, weekly: false })).toBe(true);
  });
});
