import { describe, expect, it, vi } from 'vitest';

// pure parts only: the database and flags are never reached
vi.mock('@/lib/supabase/admin', () => ({ createServiceClient: () => { throw new Error('no db in unit tests'); } }));
vi.mock('@/lib/server/gen/agents', () => ({ featureOn: async () => false }));
vi.mock('@/lib/api/catalog', () => ({ useCatalog: () => ({ data: undefined }), modelHidden: () => false, modelMaintenance: () => false, useFeature: () => true }));

import { balanceAlert, balanceSignal, modelsOnlyOn, nextBalanceState, pauseFlag, MAINTENANCE_MESSAGE, MAINTENANCE_REFUND_MESSAGE } from '@/lib/server/gen/provider-health';
import { classifyHttp } from '@/lib/server/gen/types';
import { maintenanceAlternatives } from '@/components/studio/pickers';
import { models } from '@/lib/catalog/models';
import { localizeServerMessage } from '@/lib/api/server-messages';
import ar from '@/messages/ar/studio.json';
import en from '@/messages/en/studio.json';
import arCredits from '@/messages/ar/credits.json';
import enCredits from '@/messages/en/credits.json';

describe('pause switch: which models go under maintenance', () => {
  const routes = [
    { model: 'veo-3-1', provider: 'replicate' as const },
    { model: 'flux-schnell', provider: 'replicate' as const },
    { model: 'flux-schnell', provider: 'fal' as const },
    { model: 'seedance-2-6', provider: 'fal' as const },
    { model: 'eleven-v3', provider: 'elevenlabs' as const },
  ];
  it('switch off → nothing changes', () => {
    expect(modelsOnlyOn(routes, new Set()).size).toBe(0);
  });
  it('Replicate paused → only models with no other route', () => {
    expect([...modelsOnlyOn(routes, new Set(['replicate']))]).toEqual(['veo-3-1']);
  });
  it('the flag name the owner turns on and off', () => {
    expect(pauseFlag('replicate')).toBe('providers.replicate_paused');
  });
});

describe('balance signals', () => {
  it('402 Insufficient credit = empty', () => {
    const e = classifyHttp('replicate', 402, '{"title":"Insufficient credit","status":402}');
    expect(balanceSignal(e.kind, 'replicate', e.message)).toBe('empty');
  });
  it('Replicate slowing a low account = low (not empty)', () => {
    const e = classifyHttp('replicate', 429, 'Request was throttled. Your rate limit is reduced until you have more than $5 in credit. Expected available in 9 seconds.');
    expect(e.kind).toBe('rate_limited');
    expect(balanceSignal(e.kind, 'replicate', e.message)).toBe('low');
  });
  it('an ordinary throttle or outage says nothing about the balance', () => {
    expect(balanceSignal('rate_limited', 'replicate', 'Request was throttled. resets in ~3s')).toBeNull();
    expect(balanceSignal('unavailable', 'fal', 'bad gateway')).toBeNull();
  });
  it('fal out of credit = empty', () => {
    expect(balanceSignal('no_balance', 'fal', 'Exhausted balance')).toBe('empty');
  });
});

describe('one alert per state', () => {
  const at = (state: 'ok' | 'low' | 'empty', checkedAt: number) => ({ state, source: 'job', since: new Date(checkedAt).toISOString(), checkedAt: new Date(checkedAt).toISOString() });
  const now = Date.parse('2026-12-25T10:00:00Z');
  it('empty → a success brings it back to ok (re-arms the alert)', () => {
    expect(nextBalanceState(at('empty', now - 60_000), 'ok', now, 'job')).toBe('ok');
  });
  it('low (from a throttle) stays low after a success the same day', () => {
    expect(nextBalanceState(at('low', now - 3600_000), 'ok', now, 'job')).toBe('low');
    expect(nextBalanceState(at('low', now - 25 * 3600_000), 'ok', now, 'job')).toBe('ok');
  });
  it('fal billing API reading decides directly', () => {
    expect(nextBalanceState(at('low', now - 60_000), 'ok', now, 'billing_api')).toBe('ok');
  });
  it('alert texts: low = warning, empty = critical naming the switch; ok = none', () => {
    expect(balanceAlert('fal', 'low', { amount: 7.5, currency: 'USD', threshold: 10 })).toMatchObject({ kind: 'provider_balance_low', severity: 'warning' });
    expect(balanceAlert('fal', 'low', { amount: 7.5, currency: 'USD', threshold: 10 })!.title).toContain('USD 7.50');
    const empty = balanceAlert('replicate', 'empty', { amount: null, currency: null })!;
    expect(empty.severity).toBe('critical');
    expect(empty.title).toContain('providers.replicate_paused');
    expect(balanceAlert('replicate', 'ok', { amount: null, currency: null })).toBeNull();
  });
});

describe('customer words', () => {
  it('Arabic and English, maintenance badge and button', () => {
    expect(ar.tags.maintenance).toBe('قيد الصيانة · راجع قريباً');
    expect(en.tags.maintenance).toBe('Under maintenance · back soon');
    expect(arCredits.maintenance).toBe('قيد الصيانة · راجع قريباً');
    expect(enCredits.maintenance).toBe('Under maintenance · back soon');
    expect(ar.toast.codes.model_maintenance).toBeTruthy();
    expect(en.toast.codes.model_maintenance).toBeTruthy();
  });
  it('the server messages have Arabic', () => {
    expect(localizeServerMessage(MAINTENANCE_MESSAGE, 'ar')).toContain('قيد الصيانة');
    expect(localizeServerMessage(MAINTENANCE_REFUND_MESSAGE, 'ar')).toContain('رجّعنا');
  });
});

describe('alternatives for a model under maintenance', () => {
  const veo = models.find((m) => m.slug === 'veo-3-1')!;
  const on = (slugs: string[]) => ({ table: {} as never, models: Object.fromEntries(models.map((m) => [m.slug, { enabled: slugs.includes(m.slug), comingSoon: false }])) });
  it('only working video models, never itself, at most 3', () => {
    const alts = maintenanceAlternatives(veo, models, on(['seedance-2-6', 'grok-imagine-1-5', 'muse-video-2', 'magi-2', 'flux-schnell']));
    expect(alts.length).toBe(3);
    for (const m of alts) {
      expect(m.kind).toBe('video');
      expect(m.slug).not.toBe('veo-3-1');
      expect(['seedance-2-6', 'grok-imagine-1-5', 'muse-video-2', 'magi-2']).toContain(m.slug);
    }
  });
  it('nothing working → nothing offered', () => {
    expect(maintenanceAlternatives(veo, models, on([]))).toEqual([]);
  });
});

describe('fal balance from its billing API', () => {
  it('reads credits.current_balance; a key without permission says how to fix it', async () => {
    const { readFalBalance } = await import('@/lib/server/gen/provider-health');
    const prev = { k: process.env.FAL_KEY, b: process.env.FAL_BILLING_KEY };
    process.env.FAL_KEY = 'test-only';
    delete process.env.FAL_BILLING_KEY;
    try {
      const seen: string[] = [];
      const ok = await readFalBalance((async (url: string, init: RequestInit) => {
        seen.push(`${url} ${(init.headers as Record<string, string>).Authorization.slice(0, 4)}`);
        return new Response(JSON.stringify({ username: 'x', credits: { current_balance: 24.5, currency: 'USD' } }), { status: 200 });
      }) as unknown as typeof fetch);
      expect(ok).toEqual({ amount: 24.5, currency: 'USD' });
      expect(seen[0]).toBe('https://api.fal.ai/v1/account/billing?expand=credits Key ');
      const denied = await readFalBalance((async () => new Response('{"error":{"type":"authorization_error"}}', { status: 403 })) as unknown as typeof fetch);
      expect(denied).toMatchObject({ error: expect.stringContaining('FAL_BILLING_KEY') });
    } finally {
      if (prev.k === undefined) delete process.env.FAL_KEY; else process.env.FAL_KEY = prev.k;
      if (prev.b !== undefined) process.env.FAL_BILLING_KEY = prev.b;
    }
  });
});

describe('automatic maintenance: providers out of credit', async () => {
  const { outOfCreditProviders, AUTO_MAINTENANCE_MS } = await import('@/lib/server/gen/provider-health');
  const now = Date.parse('2026-12-25T04:00:00Z');
  const iso = (ms: number) => new Date(ms).toISOString();
  const row = (o: Partial<Parameters<typeof outOfCreditProviders>[0][number]>) => ({ id: 'replicate' as const, enabled: true, unavailable_until: null, last_error: null, config: null, ...o });
  it('blocks while cooling down after "out of credit"', () => {
    expect(outOfCreditProviders([row({ unavailable_until: iso(now + 60_000), last_error: 'no_balance: Insufficient credit' })], now).has('replicate')).toBe(true);
  });
  it('keeps blocking after the 30-minute cooldown while the empty state is recent', () => {
    const b = { state: 'empty' as const, source: 'job', since: iso(now - 3600_000), checkedAt: iso(now - 3600_000) };
    expect(outOfCreditProviders([row({ unavailable_until: iso(now - 1000), last_error: 'no_balance: x', config: { balance: b } })], now).has('replicate')).toBe(true);
  });
  it('lets one try through after 6 hours, and never blocks a healthy, busy or switched-off provider', () => {
    const old = { state: 'empty' as const, source: 'job', since: iso(now - AUTO_MAINTENANCE_MS - 1), checkedAt: iso(now - AUTO_MAINTENANCE_MS - 1) };
    expect(outOfCreditProviders([row({ config: { balance: old } })], now).size).toBe(0);
    expect(outOfCreditProviders([row({ unavailable_until: iso(now + 60_000), last_error: 'rate_limited: slow down' })], now).size).toBe(0);
    expect(outOfCreditProviders([row({ config: { balance: { state: 'ok', source: 'job', since: iso(now), checkedAt: iso(now) } } })], now).size).toBe(0);
    expect(outOfCreditProviders([row({ enabled: false, unavailable_until: iso(now + 60_000), last_error: 'no_balance: x' })], now).size).toBe(0);
  });
});
