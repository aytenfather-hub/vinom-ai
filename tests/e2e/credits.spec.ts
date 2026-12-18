import { test, expect } from '@playwright/test';

/** Credit system over HTTP (the real API routes). Desktop project only. */
test.describe('credits over HTTP', () => {
  test.beforeEach(async ({ request }, info) => {
    test.skip(info.project.name !== 'desktop', 'desktop only');
    await request.post('/api/dev/reset');
  });

  const body = { tool: 'video.create', prompt: 'dunes at golden hour', params: { model: 'seedance-1-lite', duration: 5, resolution: '720p', aspectRatio: '16:9' } };

  test('server rejects any client-sent cost', async ({ request }) => {
    await request.post('/api/auth/demo', { data: { as: 'pro' } });
    for (const key of ['cost', 'credits', 'amount', 'price', 'total']) {
      const r = await request.post('/api/generations', { data: { ...body, [key]: 1 } });
      expect(r.status()).toBe(400);
      expect((await r.json()).error.code).toBe('client_cost_forbidden');
    }
    const nested = await request.post('/api/generations', { data: { ...body, params: { ...body.params, credits: 0 } } });
    expect(nested.status()).toBe(400);
  });

  test('quote changes with settings and matches the charge', async ({ request }) => {
    await request.post('/api/auth/demo', { data: { as: 'pro' } });
    const q1 = await (await request.post('/api/credits/quote', { data: { tool: body.tool, params: body.params } })).json();
    const q2 = await (await request.post('/api/credits/quote', { data: { tool: body.tool, params: { ...body.params, duration: 10, sound: true } } })).json();
    expect(q2.total).toBeGreaterThan(q1.total);
    const before = (await (await request.get('/api/me')).json()).wallet.balance;
    const g = await (await request.post('/api/generations', { data: body })).json();
    expect(g.generation.cost).toBe(q1.total);
    const after = (await (await request.get('/api/me')).json()).wallet.balance;
    expect(after).toBe(before - q1.total);
  });

  test('failed generation is refunded automatically', async ({ request }) => {
    await request.post('/api/auth/demo', { data: { as: 'pro' } });
    const before = (await (await request.get('/api/me')).json()).wallet.balance;
    const { generation } = await (await request.post('/api/generations', { data: { ...body, prompt: 'test [fail]' } })).json();
    let g = generation;
    for (let i = 0; i < 60 && (g.status === 'queued' || g.status === 'running'); i++) {
      await new Promise((r) => setTimeout(r, 1000));
      g = (await (await request.get(`/api/generations/${g.id}`)).json()).generation;
    }
    expect(g.status).toBe('failed');
    const me = await (await request.get('/api/me')).json();
    expect(me.wallet.balance).toBe(before);
    const ledger = await (await request.get('/api/credits/ledger')).json();
    expect(ledger.items.some((l: { kind: string; ref: string }) => l.kind === 'refund' && l.ref === g.id)).toBe(true);
  });

  test('insufficient credits are blocked with 402', async ({ request }) => {
    await request.post('/api/auth/demo', { data: { as: 'free' } });
    const r = await request.post('/api/generations', { data: { ...body, params: { ...body.params, duration: 15 } } });
    expect(r.status()).toBe(402);
    expect((await r.json()).error.code).toBe('insufficient_credits');
  });

  test('ownership: another user cannot read my generation', async ({ request, playwright }) => {
    await request.post('/api/auth/demo', { data: { as: 'pro' } });
    const { generation } = await (await request.post('/api/generations', { data: body })).json();
    const other = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL });
    await other.post('/api/auth/demo', { data: { as: 'free' } });
    expect((await other.get(`/api/generations/${generation.id}`)).status()).toBe(404);
    expect((await other.delete(`/api/generations/${generation.id}`)).status()).toBe(404);
    await other.dispose();
  });

  test('admin APIs refuse non-admins', async ({ request }) => {
    await request.post('/api/auth/demo', { data: { as: 'pro' } });
    const r = await request.get('/api/admin/users');
    expect([401, 403, 404]).toContain(r.status());
  });
});
