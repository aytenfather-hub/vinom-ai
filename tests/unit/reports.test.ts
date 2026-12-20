import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase } from './fake-supabase';

/** POST /api/reports on real data with a mocked service client: validation, public-only, no self-report, dedupe, alerts. */
const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const PUB = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MINE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const PRIVATE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const DELETED = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

let fake: ReturnType<typeof fakeSupabase>;
const session = { user: { id: ME, email: 'me@example.com', role: 'user' } as Record<string, unknown> | null };
const limiter = { allow: true };

vi.mock('@/lib/supabase/admin', () => ({ createServiceClient: () => fake.client }));
vi.mock('@/lib/server/session', () => ({ getSessionUser: async () => session.user }));
vi.mock('@/lib/server/rate-limit', () => ({ rateLimit: async () => limiter.allow }));
vi.mock('@/lib/env', async (orig) => ({ ...(await orig<typeof import('@/lib/env')>()), isRealData: () => true }));

const { createReportReal, reportBody } = await import('@/lib/server/reports');
const { POST } = await import('@/app/api/reports/route');

const post = (body: unknown) => POST(new Request('http://x/api/reports', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }), {} as never);

beforeEach(() => {
  session.user = { id: ME, email: 'me@example.com', role: 'user' };
  limiter.allow = true;
  fake = fakeSupabase({
    generations: [
      { id: PUB, user_id: OTHER, published: true, deleted_at: null, status: 'succeeded' },
      { id: MINE, user_id: ME, published: true, deleted_at: null, status: 'succeeded' },
      { id: PRIVATE, user_id: OTHER, published: false, deleted_at: null, status: 'succeeded' },
      { id: DELETED, user_id: OTHER, published: true, deleted_at: '2026-12-01T00:00:00Z', status: 'succeeded' },
    ],
    profiles: [
      { user_id: ME, username: 'me', status: 'active' },
      { user_id: OTHER, username: 'someone', status: 'active' },
    ],
    reports: [],
  });
});

describe('report body validation', () => {
  it('accepts one target, an AUP reason and optional details up to 1000 chars', () => {
    expect(reportBody.safeParse({ generationId: PUB, reason: 'sexual' }).success).toBe(true);
    expect(reportBody.safeParse({ username: 'someone', reason: 'hate', details: 'x'.repeat(1000) }).success).toBe(true);
  });
  it('rejects a missing/unknown reason, two targets, no target and long details', () => {
    expect(reportBody.safeParse({ generationId: PUB }).success).toBe(false);
    expect(reportBody.safeParse({ generationId: PUB, reason: 'nsfw' }).success).toBe(false);
    expect(reportBody.safeParse({ generationId: PUB, username: 'someone', reason: 'other' }).success).toBe(false);
    expect(reportBody.safeParse({ reason: 'other' }).success).toBe(false);
    expect(reportBody.safeParse({ generationId: PUB, reason: 'other', details: 'x'.repeat(1001) }).success).toBe(false);
  });
});

describe('createReportReal', () => {
  it('stores a report on a public item with the owner as target', async () => {
    const r = await createReportReal(ME, { generationId: PUB, reason: 'copyright', details: 'my logo' });
    expect(r).toMatchObject({ ok: true, duplicate: false });
    expect(fake.tables.reports).toHaveLength(1);
    expect(fake.tables.reports[0]).toMatchObject({ reporter_id: ME, generation_id: PUB, target_user_id: OTHER, reason: 'copyright', details: 'my logo', status: 'open' });
    expect(fake.rpcs).toHaveLength(0);
  });

  it('never lets someone report their own item or profile', async () => {
    expect(await createReportReal(ME, { generationId: MINE, reason: 'other' })).toMatchObject({ ok: false, status: 400, code: 'cannot_report_self' });
    expect(await createReportReal(ME, { username: '@Me', reason: 'other' })).toMatchObject({ ok: false, code: 'cannot_report_self' });
    expect(fake.tables.reports).toHaveLength(0);
  });

  it('only public items can be reported (unpublished, deleted, unknown, non-uuid → 404)', async () => {
    for (const id of [PRIVATE, DELETED, 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'gen_123']) {
      expect(await createReportReal(ME, { generationId: id, reason: 'other' })).toMatchObject({ ok: false, status: 404 });
    }
    expect(fake.tables.reports).toHaveLength(0);
  });

  it('dedupes: same reporter + same item while open → ok, no new row; a new report after resolution is stored', async () => {
    const a = await createReportReal(ME, { generationId: PUB, reason: 'sexual' });
    const b = await createReportReal(ME, { generationId: PUB, reason: 'violence' });
    expect(a).toMatchObject({ ok: true, duplicate: false });
    expect(b).toMatchObject({ ok: true, duplicate: true });
    expect(fake.tables.reports).toHaveLength(1);
    fake.tables.reports[0].status = 'dismissed';
    expect(await createReportReal(ME, { generationId: PUB, reason: 'sexual' })).toMatchObject({ ok: true, duplicate: false });
    expect(fake.tables.reports).toHaveLength(2);
  });

  it('dedupes profile reports separately from item reports', async () => {
    await createReportReal(ME, { generationId: PUB, reason: 'hate' });
    expect(await createReportReal(ME, { username: 'someone', reason: 'hate' })).toMatchObject({ duplicate: false });
    expect(await createReportReal(ME, { username: 'someone', reason: 'hate' })).toMatchObject({ duplicate: true });
    expect(fake.tables.reports.filter((r) => r.generation_id === null)).toHaveLength(1);
    expect(fake.tables.reports.find((r) => r.generation_id === null)).toMatchObject({ target_user_id: OTHER });
  });

  it('a report about minors raises a critical admin alert', async () => {
    await createReportReal(ME, { generationId: PUB, reason: 'minors' });
    expect(fake.rpcs).toHaveLength(1);
    expect(fake.rpcs[0]).toMatchObject({ name: 'raise_admin_alert', args: { p_severity: 'critical', p_kind: 'content_report_minor' } });
  });
});

describe('POST /api/reports (real mode)', () => {
  it('requires sign-in', async () => {
    session.user = null;
    expect((await post({ generationId: PUB, reason: 'other' })).status).toBe(401);
  });
  it('validates the body', async () => {
    const res = await post({ generationId: PUB, reason: 'not-a-reason' });
    expect(res.status).toBe(400);
    expect(fake.tables.reports).toHaveLength(0);
  });
  it('rate limits', async () => {
    limiter.allow = false;
    expect((await post({ generationId: PUB, reason: 'other' })).status).toBe(429);
  });
  it('answers ok for a new and for a duplicate report, 400 for self-reports', async () => {
    expect(await (await post({ generationId: PUB, reason: 'other' })).json()).toEqual({ ok: true });
    expect(await (await post({ generationId: PUB, reason: 'other' })).json()).toEqual({ ok: true });
    expect(fake.tables.reports).toHaveLength(1);
    const self = await post({ generationId: MINE, reason: 'other' });
    expect(self.status).toBe(400);
    expect((await self.json()).error.code).toBe('cannot_report_self');
  });
});
