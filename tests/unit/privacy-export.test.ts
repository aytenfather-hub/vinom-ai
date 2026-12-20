import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase } from './fake-supabase';

/** Settings → "Download my data" on real data (mocked service client): only the signed-in user's rows leave the server. */
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
let fake: ReturnType<typeof fakeSupabase>;
vi.mock('@/lib/supabase/admin', () => ({ createServiceClient: () => fake.client }));
const { exportUserDataReal } = await import('@/lib/server/privacy-export');

const OWNER_COLS: Record<string, string> = { reports: 'reporter_id', referrals: 'referrer_id', follows: 'follower_id' };

beforeEach(() => {
  const both = (table: string, mk: (uid: string, tag: string) => Record<string, unknown>) =>
    [mk(A, 'A'), mk(B, 'B')].map((r) => ({ ...r, created_at: '2026-12-01T00:00:00Z' }));
  fake = fakeSupabase({
    profiles: [{ user_id: A, username: 'alice', display_name: 'Alice', preferences: { theme: 'dark' }, status: 'active' }, { user_id: B, username: 'bob', display_name: 'SECRET-B', preferences: { theme: 'B' }, status: 'active' }],
    wallets: [{ user_id: A, balance: 10 }, { user_id: B, balance: 999999 }],
    billing_profiles: [{ user_id: A, full_name: 'Alice A' }, { user_id: B, full_name: 'SECRET-B' }],
    generations: both('generations', (uid, tag) => ({ id: `gen-${tag}`, user_id: uid, prompt: `prompt ${tag === 'B' ? 'SECRET-B' : 'mine'}`, params: { aspectRatio: '1:1', _wm: true, _rv: { extraUsd: 0.2 } }, outputs: [{ path: `${uid}/gen-${tag}/0.png` }], provider_meta: { cost: 1 }, spend_usd: 0.04 })),
    assets: both('assets', (uid, tag) => ({ id: `asset-${tag}`, user_id: uid, storage_path: `${uid}/x.png`, name: tag === 'B' ? 'SECRET-B' : 'mine' })),
    credit_ledger: both('credit_ledger', (uid, tag) => ({ id: `l-${tag}`, user_id: uid, amount: 5, actor_id: B, description: tag === 'B' ? 'SECRET-B' : 'grant' })),
    billing_orders: both('billing_orders', (uid, tag) => ({ id: `o-${tag}`, user_id: uid, consent_text: tag === 'B' ? 'SECRET-B' : 'I agree', consent_at: '2026-12-01T00:00:00Z', stripe_session_id: 'cs_live_x' })),
    billing_documents: both('billing_documents', (uid, tag) => ({ id: `d-${tag}`, user_id: uid, number: tag === 'B' ? 'SECRET-B' : 'INV-1', total_minor: 100, verify_token: 'tok', snapshot: { buyer: 'x' }, issued_at: '2026-12-01T00:00:00Z' })),
    reports: both('reports', (uid, tag) => ({ id: `r-${tag}`, reporter_id: uid, target_user_id: tag === 'A' ? B : A, reason: 'other', details: tag === 'B' ? 'SECRET-B' : 'spam' })),
    notifications: both('notifications', (uid, tag) => ({ id: `n-${tag}`, user_id: uid, title: tag === 'B' ? 'SECRET-B' : 'hi' })),
    api_keys: both('api_keys', (uid, tag) => ({ id: `k-${tag}`, user_id: uid, prefix: 'vk_', secret_hash: 'HASH-SHOULD-NOT-LEAK' })),
    support_tickets: both('support_tickets', (uid, tag) => ({ id: `t-${tag}`, user_id: uid, subject: tag === 'B' ? 'SECRET-B' : 'help', messages: [{ from: 'staff', author: 'Staff Person', body: 'reply', at: 'x' }] })),
    characters: both('characters', (uid, tag) => ({ id: `c-${tag}`, user_id: uid, name: tag === 'B' ? 'SECRET-B' : 'me' })),
    projects: both('projects', (uid, tag) => ({ id: `p-${tag}`, user_id: uid, name: tag === 'B' ? 'SECRET-B' : 'proj' })),
    folders: both('folders', (uid, tag) => ({ id: `f-${tag}`, user_id: uid, name: tag === 'B' ? 'SECRET-B' : 'folder' })),
    subscriptions: both('subscriptions', (uid, tag) => ({ id: `s-${tag}`, user_id: uid, plan_id: tag === 'B' ? 'SECRET-B' : 'pro', stripe_customer_id: 'cus_x' })),
  });
});

describe('exportUserDataReal', () => {
  it('filters every query by the user id on the owner column', async () => {
    await exportUserDataReal({ id: A, email: 'a@example.com', createdAt: '2026-01-01', emailVerified: true });
    const selects = fake.queries.filter((q) => q.op === 'select');
    expect(selects.length).toBeGreaterThan(20);
    for (const q of selects) {
      const owner = OWNER_COLS[q.table] ?? 'user_id';
      expect(q.filters, `${q.table} must be filtered by ${owner}`).toContainEqual([owner, 'eq', A]);
    }
    expect(fake.queries.every((q) => q.op === 'select')).toBe(true); // read-only
  });

  it('contains the user’s own data and nothing of the other user', async () => {
    const out = await exportUserDataReal({ id: A, email: 'a@example.com', createdAt: '2026-01-01', emailVerified: true }) as Record<string, unknown>;
    const json = JSON.stringify(out);
    expect(json).not.toContain('SECRET-B');
    expect(json).not.toContain(B); // not even another user's id (reports' target, ledger actor)
    expect(json).not.toContain('HASH-SHOULD-NOT-LEAK');
    expect(json).not.toContain('cs_live_x');
    expect(json).not.toContain('cus_x');
    expect(json).not.toContain('verify_token');
    expect(json).not.toContain('Staff Person');
    expect(out.account).toEqual({ id: A, email: 'a@example.com', createdAt: '2026-01-01', emailVerified: true });
    expect(out.preferences).toEqual({ theme: 'dark' });
    expect(out).toMatchObject({ profile: { username: 'alice' }, wallet: { balance: 10 }, billingProfile: { full_name: 'Alice A' } });
    const gens = out.generations as Record<string, unknown>[];
    expect(gens).toHaveLength(1);
    expect(gens[0].params).toEqual({ aspectRatio: '1:1' }); // server-only "_" keys removed
    expect(gens[0].outputs).toEqual([{ path: `${A}/gen-A/0.png` }]); // storage paths, no signed URLs
    expect(gens[0]).not.toHaveProperty('provider_meta');
    expect((out.billingOrders as Record<string, unknown>[])[0]).toMatchObject({ consent_text: 'I agree', consent_at: '2026-12-01T00:00:00Z' });
    expect((out.billingDocuments as Record<string, unknown>[])[0]).toMatchObject({ number: 'INV-1', total_minor: 100 });
    expect(out.reportsFiled).toEqual([expect.objectContaining({ id: 'r-A', details: 'spam' })]);
    expect((out.supportTickets as { messages: unknown[] }[])[0].messages).toEqual([{ from: 'staff', body: 'reply', at: 'x' }]);
  });

  it('drops a row of another user even if a query returned one', async () => {
    // simulate a broken filter: the fake ignores eq on user_id for notifications
    const orig = fake.client.from;
    fake.client.from = (t: string) => {
      const q = orig(t);
      if (t !== 'notifications') return q;
      const eq = q.eq;
      q.eq = (c: string, v: unknown) => (c === 'user_id' ? q : eq(c, v));
      return q;
    };
    const out = await exportUserDataReal({ id: A, email: 'a@example.com', createdAt: '2026-01-01', emailVerified: true }) as Record<string, unknown>;
    expect(JSON.stringify(out.notifications)).not.toContain('SECRET-B');
    expect(out.notifications).toHaveLength(1);
  });
});
