import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hasArabic, needsTranslation, providerText, reviewOutcome, REVIEW_REFUND_MESSAGE } from '@/lib/catalog/prompt-language';
import { localizeServerMessage } from '@/lib/api/server-messages';
import { getModel } from '@/lib/catalog/models';

// ---- no network, no money: Claude and the database are stand-ins
const calls: { system: string; content: string; model: string; thinking: unknown }[] = [];
const spend: { fn: string; args: unknown }[] = [];
const usage: unknown[] = [];
let reply: { stop_reason: string; parsed_output: { prompt: string } | null } = { stop_reason: 'end_turn', parsed_output: { prompt: 'A cup of Arabic coffee with dates on a brass tray, morning light' } };
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = {
      parse: async (req: { system: string; model: string; thinking: unknown; messages: { content: string }[] }) => {
        calls.push({ system: req.system, content: req.messages[0].content, model: req.model, thinking: req.thinking });
        return { ...reply, usage: { input_tokens: 290, output_tokens: 24 } };
      },
    };
  },
}));
vi.mock('@/lib/supabase/admin', () => ({
  createServiceClient: () => ({
    rpc: async (fn: string, args: unknown) => { spend.push({ fn, args }); return { data: true }; },
    from: () => ({ insert: async (row: unknown) => { usage.push(row); return {}; } }),
  }),
}));

beforeEach(() => { calls.length = 0; spend.length = 0; usage.length = 0; process.env.ANTHROPIC_API_KEY = 'test-key-not-real'; });

describe('which descriptions are translated', () => {
  it('Arabic letters only', () => {
    expect(hasArabic('كوب قهوة عربية مع تمر')).toBe(true);
    expect(hasArabic('A red apple, ٣ apples')).toBe(false); // Arabic-Indic digits are not words
    expect(hasArabic('')).toBe(false);
  });
  it('picture and video models, never audio, never a model tagged arabic', () => {
    const flux = getModel('flux-schnell')!;
    expect(needsTranslation({ kind: flux.kind, tags: flux.tags, prompt: 'كوب قهوة عربية مع تمر' })).toBe(true);
    expect(needsTranslation({ kind: flux.kind, tags: flux.tags, prompt: 'A single red apple' })).toBe(false);
    expect(needsTranslation({ kind: 'video', tags: [], prompt: 'جمل يمشي في الصحراء' })).toBe(true);
    expect(needsTranslation({ kind: 'audio', tags: [], prompt: 'مرحبا بكم في فينوم' })).toBe(false); // speech is the product
    expect(needsTranslation({ kind: 'image', tags: ['arabic'], prompt: 'قهوة' })).toBe(false);
  });
  it('a reply still in Arabic is not used; quoted sign text may stay Arabic', () => {
    expect(providerText('قهوة', 'قهوة عربية')).toBe('قهوة');
    expect(providerText('قهوة', '')).toBe('قهوة');
    expect(providerText('لافتة مكتوب عليها «أهلاً»', 'A shop sign that reads «أهلاً»')).toBe('A shop sign that reads «أهلاً»');
  });
});

describe('translatePrompt (Claude Haiku, metered)', () => {
  it('sends the Arabic once, cheapest settings, logs the real cost', async () => {
    const { translatePrompt, CLAUDE_MODEL } = await import('@/lib/server/gen/agents');
    const out = await translatePrompt('u1', 'كوب قهوة عربية مع تمر على صينية نحاس، ضوء الصباح', 'g1');
    expect(out).toBe('A cup of Arabic coffee with dates on a brass tray, morning light');
    expect(calls).toHaveLength(1);
    expect(calls[0].model).toBe(CLAUDE_MODEL);
    expect(calls[0].model).toBe('claude-haiku-5-5');
    expect(calls[0].thinking).toEqual({ type: 'disabled' });
    expect(calls[0].content).toContain('كوب قهوة عربية');
    expect(spend.map((s) => s.fn)).toEqual(['reserve_spend', 'adjust_spend']); // counted against the daily cap
    const row = usage[0] as { feature: string; usd: number; ref: string };
    expect(row.feature).toBe('translate');
    expect(row.ref).toBe('g1');
    expect(row.usd).toBeCloseTo(290 * 0.1e-6 + 24 * 0.5e-6, 8); // ≈ $0.00004
    expect(row.usd).toBeLessThan(0.0005);
  });
  it('a refusal is an error (the engine keeps the original words)', async () => {
    reply = { stop_reason: 'refusal', parsed_output: null };
    const { translatePrompt } = await import('@/lib/server/gen/agents');
    await expect(translatePrompt('u1', 'قهوة', null)).rejects.toThrow();
    reply = { stop_reason: 'end_turn', parsed_output: { prompt: 'Coffee' } };
  });
});

describe('reviewer: a wrong result is never delivered (reviewer.refund_on_fail)', () => {
  const base = { failed: true, retried: false, rerunnable: true, canPay: true, refundOn: true };
  it('first rejection → one more try, paid by the platform', () => expect(reviewOutcome(base)).toBe('rerun'));
  it('rejected twice → refund', () => expect(reviewOutcome({ ...base, retried: true })).toBe('refund'));
  it('rejected and no budget for a second try → refund', () => expect(reviewOutcome({ ...base, canPay: false })).toBe('refund'));
  it('a good result is delivered', () => expect(reviewOutcome({ ...base, failed: false })).toBe('deliver'));
  it('switch off → old behaviour (delivered)', () => expect(reviewOutcome({ ...base, retried: true, refundOn: false })).toBe('deliver'));
  it('the message is clear in both languages and says the credits came back', () => {
    expect(REVIEW_REFUND_MESSAGE).toMatch(/Your credits were refunded\.$/);
    const ar = localizeServerMessage(REVIEW_REFUND_MESSAGE, 'ar');
    expect(ar).toContain('رجّعنا رصيدك');
    expect(ar).not.toBe(REVIEW_REFUND_MESSAGE);
  });
});

describe('engine wiring', () => {
  const src = readFileSync('lib/server/gen/engine.ts', 'utf8');
  it('translates just before the provider call, behind its switch, and keeps the customer’s words', () => {
    expect(src).toContain("featureOn('studio.translate_prompt')");
    expect(src.indexOf('req = await translatedRequest(userId, req);')).toBeLessThan(src.indexOf('await submitWithFallback(routes, req'));
    expect(src).toContain('_tp: english'); // stored for the re-run, the row's prompt is untouched
    expect(src).toContain("filter(([k]) => k !== '_tp')"); // never sent to the browser
    expect(src).toContain('delete params._tp;'); // never taken from the browser
  });
  it('the reviewer re-run sends the same English', () => {
    expect(src).toContain("const sent = typeof params._tp === 'string' && params._tp ? params._tp : g.prompt;");
  });
});
