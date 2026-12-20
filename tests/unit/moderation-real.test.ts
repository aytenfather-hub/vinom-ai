import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase } from './fake-supabase';

/** Admin moderation on real data (mocked service client): queue shape, dismiss / warn / unpublish / delete, audit, owner notice. */
const ADMIN = { id: '99999999-9999-4999-8999-999999999999' };
const OWNER = '22222222-2222-4222-8222-222222222222';
const REPORTER = '11111111-1111-4111-8111-111111111111';
const GEN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const R1 = 'e1111111-1111-4111-8111-111111111111';
const R2 = 'f2222222-2222-4222-8222-222222222222';

let fake: ReturnType<typeof fakeSupabase>;
const audits: unknown[][] = [];
vi.mock('@/lib/supabase/admin', () => ({ createServiceClient: () => fake.client }));
vi.mock('@/lib/server/gen/admin', () => ({
  auditReal: async (...a: unknown[]) => { audits.push(a); },
  toAdmin: async (rows: { id: string; user_id: string; prompt: string }[]) => rows.map((r) => ({ id: r.id, userId: r.user_id, prompt: r.prompt, author: { displayName: 'Owner', username: 'owner', avatarSeed: r.user_id } })),
}));
vi.mock('@/lib/server/admin-users', () => ({ setStatus: async () => 'ok' }));
const { moderateReal, moderationQueueReal } = await import('@/lib/server/moderation-real');

beforeEach(() => {
  audits.length = 0;
  fake = fakeSupabase({
    generations: [{ id: GEN, user_id: OWNER, prompt: 'a cat', published: true, deleted_at: null, status: 'succeeded' }],
    assets: [{ id: 'as1', generation_id: GEN, user_id: OWNER, trashed_at: null }],
    profiles: [{ user_id: OWNER, username: 'owner', display_name: 'Owner', status: 'active' }, { user_id: REPORTER, username: 'rep', display_name: 'Rep', status: 'active' }],
    reports: [
      { id: R1, reporter_id: REPORTER, generation_id: GEN, target_user_id: OWNER, reason: 'sexual', details: 'look', status: 'open', created_at: '2026-12-20T10:00:00Z' },
      { id: R2, reporter_id: OWNER, generation_id: GEN, target_user_id: OWNER, reason: 'other', details: null, status: 'open', created_at: '2026-12-20T09:00:00Z' },
    ],
    banned_words: [{ word: 'cat' }],
    notifications: [],
  });
});

describe('moderation on real data', () => {
  it('lists open reports in the admin UI shape with the item', async () => {
    const q = await moderationQueueReal();
    expect(q.real).toBe(true);
    expect(q.reports[0]).toMatchObject({ id: R1, status: 'pending', reason: 'sexual', note: 'look', reporter: 'Rep', generation: { id: GEN, prompt: 'a cat' }, target: { username: 'owner' } });
    expect(q.flagged).toHaveLength(0); // the banned-word match is already reported
    expect(q.bannedWords).toEqual(['cat']);
  });

  it('delete: soft-deletes + unpublishes the item, trashes its files, closes all open reports on it, notifies the owner with the appeal link, audits', async () => {
    const r = await moderateReal(ADMIN, { action: 'delete', reportId: R1, reason: 'AUP 2.8' });
    expect(r).toEqual({ ok: true, reportId: R1, status: 'removed' });
    expect(fake.tables.generations[0]).toMatchObject({ published: false });
    expect(fake.tables.generations[0].deleted_at).toBeTruthy();
    expect(fake.tables.assets[0].trashed_at).toBeTruthy();
    expect(fake.tables.reports.map((x) => [x.status, x.resolved_by])).toEqual([['removed', ADMIN.id], ['removed', ADMIN.id]]);
    expect(fake.tables.notifications).toEqual([expect.objectContaining({ user_id: OWNER, kind: 'content_removed', href: `/contact?topic=appeal&kind=removed&ref=${GEN}` })]);
    expect(audits[0]).toEqual([ADMIN, 'moderation.delete', 'generation', GEN, expect.objectContaining({ report: R1, owner: OWNER, status: 'removed' }), 'AUP 2.8']);
  });

  it('approve = dismiss: the item stays, no notice', async () => {
    const r = await moderateReal(ADMIN, { action: 'approve', reportId: R1 });
    expect(r).toMatchObject({ ok: true, status: 'dismissed' });
    expect(fake.tables.generations[0]).toMatchObject({ published: true, deleted_at: null });
    expect(fake.tables.notifications).toHaveLength(0);
  });

  it('warn: report upheld, item stays, owner gets a warning notice', async () => {
    const r = await moderateReal(ADMIN, { action: 'warn', reportId: R1 });
    expect(r).toMatchObject({ ok: true, status: 'warned' });
    expect(fake.tables.reports[0].status).toBe('approved');
    expect(fake.tables.generations[0].published).toBe(true);
    expect(fake.tables.notifications[0]).toMatchObject({ kind: 'content_warning' });
  });

  it('ban needs a reason; unknown report → 404', async () => {
    expect(await moderateReal(ADMIN, { action: 'ban', reportId: R1 })).toMatchObject({ ok: false, code: 'reason_required' });
    expect(await moderateReal(ADMIN, { action: 'delete', reportId: '00000000-0000-4000-8000-000000000000' })).toMatchObject({ ok: false, status: 404 });
  });
});
