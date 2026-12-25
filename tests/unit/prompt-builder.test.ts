import { describe, expect, it } from 'vitest';
import { hasPhrase, togglePhrase } from '@/lib/prompt-builder';

describe('prompt builder chips', () => {
  it('adds words after what the creator typed, and a second tap removes only them', () => {
    const a = togglePhrase('a red fox', 'slow motion');
    expect(a).toBe('a red fox, slow motion');
    const b = togglePhrase(a, 'drone shot');
    expect(b).toBe('a red fox, slow motion, drone shot');
    expect(togglePhrase(b, 'slow motion')).toBe('a red fox, drone shot');
  });
  it('writes Arabic with the Arabic comma and finds words whatever the comma', () => {
    const a = togglePhrase(togglePhrase('ثعلب أحمر', 'حركة بطيئة'), 'في غابة ثلجية');
    expect(a).toBe('ثعلب أحمر، حركة بطيئة، في غابة ثلجية');
    expect(hasPhrase(a, 'حركة بطيئة')).toBe(true);
    expect(togglePhrase(a, 'حركة بطيئة')).toBe('ثعلب أحمر، في غابة ثلجية');
  });
  it('starts an empty prompt and never goes past the limit', () => {
    expect(togglePhrase('', 'a cat')).toBe('a cat');
    expect(togglePhrase('x'.repeat(1995), 'a long phrase', 2000)).toBe('x'.repeat(1995));
  });
});
