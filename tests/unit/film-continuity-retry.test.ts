import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RETRY_DELAYS_MS, transientStart } from '@/lib/gen-retry';
import { CHAIN_LINE, compileShotPrompt } from '@/lib/film-prompt';

describe('a temporary start failure is retried quietly, never one that could charge twice', () => {
  it('retries the host page 502/503/504 and our "provider busy"', () => {
    expect(transientStart({ status: 503, code: 'error' })).toBe(true);
    expect(transientStart({ status: 502, code: 'error' })).toBe(true);
    expect(transientStart({ status: 504, code: 'error' })).toBe(true);
    expect(transientStart({ status: 503, code: 'provider_unavailable' })).toBe(true);
  });
  it('never retries maintenance, credits, limits, blocked prompts or network errors', () => {
    for (const code of ['model_maintenance', 'insufficient_credits', 'concurrency_limit', 'prompt_blocked', 'user_spend_cap', 'generation_paused']) {
      expect(transientStart({ status: 503, code })).toBe(false);
    }
    expect(transientStart({ status: 500, code: 'error' })).toBe(false);
    expect(transientStart(new TypeError('Failed to fetch'))).toBe(false);
    expect(transientStart(null)).toBe(false);
  });
  it('gives up after three quiet tries (about 14 s), then shows the message', () => {
    expect(RETRY_DELAYS_MS.length).toBe(3);
    expect(RETRY_DELAYS_MS.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(15_000);
    const ed = readFileSync('components/film/editor.tsx', 'utf8');
    expect(ed).toContain('if (i >= RETRY_DELAYS_MS.length || !transientStart(e)) throw e;');
  });
});

describe('joined shots carry on from the frame before', () => {
  const shot = { prompt: 'Still kneeling by the hole, the old man lowers the sapling into the soil.', camera: [], director: undefined, shotType: null } as never;
  it('a linked shot tells the video model to continue from the first frame', () => {
    expect(compileShotPrompt(shot, {} as never, { combo: true, director: false, handles: [], chained: true })).toContain(CHAIN_LINE);
    expect(compileShotPrompt(shot, {} as never, { combo: true, director: false, handles: [] })).not.toContain(CHAIN_LINE);
  });
  it('the writer ends each shot where the next starts, one short action per shot', () => {
    const a = readFileSync('lib/server/gen/agents.ts', 'utf8');
    expect(a).toContain('ends_with: z.string()');
    expect(a).toContain('each shot after the first starts on the exact last frame of the shot before it');
    expect(a).toContain('ONE simple action that fully happens within about 5 seconds');
  });
});
