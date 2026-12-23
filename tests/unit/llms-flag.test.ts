import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = { real: true, supabase: true, flag: false as boolean | 'error' };
vi.mock('@/lib/env', async (orig) => ({
  ...(await orig<typeof import('@/lib/env')>()),
  isRealData: () => state.real,
  integrations: () => ({ supabase: state.supabase }),
}));
vi.mock('@/lib/server/gen/agents', () => ({
  featureOn: async () => {
    if (state.flag === 'error') throw new Error('db down');
    return state.flag;
  },
}));

describe('seo.llms_txt switch', () => {
  beforeEach(() => Object.assign(state, { real: true, supabase: true, flag: false }));

  it('vinomai.com (database): follows the flag', async () => {
    const { llmsOn } = await import('@/lib/seo/llms');
    expect(await llmsOn()).toBe(false);
    state.flag = true;
    expect(await llmsOn()).toBe(true);
  });

  it('a database that fails to answer keeps the files off', async () => {
    state.flag = 'error';
    const { llmsOn } = await import('@/lib/seo/llms');
    expect(await llmsOn()).toBe(false);
  });

  it('no database configured (staging preview, local demo): on, so it can be checked', async () => {
    state.supabase = false;
    const { llmsOn } = await import('@/lib/seo/llms');
    expect(await llmsOn()).toBe(true);
    state.real = false;
    state.supabase = true;
    expect(await llmsOn()).toBe(true);
  });

  it('when off, the routes answer 404', async () => {
    const r = await (await import('@/app/llms.txt/route')).GET();
    expect(r.status).toBe(404);
    const r2 = await (await import('@/app/pricing.md/route')).GET();
    expect(r2.status).toBe(404);
  });
});
