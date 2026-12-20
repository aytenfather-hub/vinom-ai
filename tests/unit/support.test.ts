import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { cleanSlugs, helpCorpus, HELP_SLUGS } from '@/lib/support/corpus';
import { claudeUsd } from '@/lib/server/gen/agents';

describe('support assistant', () => {
  it('builds the help center in one language with every article', () => {
    const ar = helpCorpus('ar');
    const en = helpCorpus('en');
    for (const slug of HELP_SLUGS) {
      expect(ar).toContain(`slug="${slug}"`);
      expect(en).toContain(`slug="${slug}"`);
    }
    expect(ar).toMatch(/[\u0600-\u06FF]/);
    expect(en).not.toMatch(/[\u0600-\u06FF]{4}/);
  });
  it('keeps only real article slugs, no repeats, at most three', () => {
    const real = [...HELP_SLUGS];
    expect(cleanSlugs(['nope', real[0], real[0], ' ' + real[1] + ' ', real[2], real[3]])).toEqual([real[0], real[1], real[2]]);
    expect(cleanSlugs(['../etc', 'javascript:alert(1)'])).toEqual([]);
  });
  it('counts prompt-cache writes and reads in the real cost', () => {
    expect(claudeUsd({ input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 1_000_000 })).toBeCloseTo(0.125);
    expect(claudeUsd({ input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 1_000_000 })).toBeCloseTo(0.01);
  });
});
