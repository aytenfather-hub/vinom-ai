import { beforeEach, describe, expect, it } from 'vitest';
import { resetDb, getDb } from '@/lib/server/db';
import { reserve, capture, release, grant, CreditError } from '@/lib/server/credits';
import { createGeneration, refreshGeneration } from '@/lib/server/jobs';
import { DEMO_USERS } from '@/lib/server/seed';

const jobs = () => (globalThis as unknown as { __vinomMockJobs: Map<string, { submittedAt: number; willFail: boolean }> }).__vinomMockJobs;
/** Fast-forward a mock job to its end. */
function finish(externalId: string, fail: boolean) {
  const j = jobs().get(externalId)!;
  j.submittedAt = Date.now() - 10 * 60_000;
  j.willFail = fail;
}

const user = (id: string) => getDb().users.get(id)!;
const wallet = (id: string) => getDb().wallets.get(id)!;
const videoBody = { tool: 'video.create', prompt: 'a lantern floating over Jeddah at night', params: { model: 'seedance-1-lite', duration: 5, resolution: '720p', aspectRatio: '16:9' } };

beforeEach(() => { resetDb(); });

describe('server-side cost only', () => {
  it.each(['cost', 'credits', 'amount', 'price', 'total', 'charge'])('rejects a client-sent "%s" at the top level', async (key) => {
    const r = await createGeneration(user(DEMO_USERS.pro), { ...videoBody, [key]: 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.status).toBe(400); expect(r.code).toBe('client_cost_forbidden'); }
  });

  it('rejects a client-sent cost hidden inside params', async () => {
    const r = await createGeneration(user(DEMO_USERS.pro), { ...videoBody, params: { ...videoBody.params, cost: 1 } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('client_cost_forbidden');
  });

  it('charges exactly the server quote, never anything else', async () => {
    const before = wallet(DEMO_USERS.pro).balance;
    const r = await createGeneration(user(DEMO_USERS.pro), videoBody);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.generation.cost).toBeGreaterThan(0);
      expect(wallet(DEMO_USERS.pro).balance).toBe(before - r.generation.cost);
      expect(wallet(DEMO_USERS.pro).held).toBe(r.generation.cost);
    }
  });
});

describe('reserve → capture / refund', () => {
  it('captures on success (ledger settled, nothing held)', async () => {
    const before = wallet(DEMO_USERS.pro).balance;
    const r = await createGeneration(user(DEMO_USERS.pro), videoBody);
    if (!r.ok) throw new Error(r.code);
    finish(r.generation.externalId!, false);
    const g = await refreshGeneration(r.generation);
    expect(g.status).toBe('succeeded');
    expect(wallet(DEMO_USERS.pro).balance).toBe(before - g.cost);
    expect(wallet(DEMO_USERS.pro).held).toBe(0);
    const line = getDb().ledger.find((l) => l.ref === g.id && l.kind === 'spend');
    expect(line?.status).toBe('settled');
    expect(getDb().assets.size).toBeGreaterThan(0);
  });

  it('refunds automatically on failure and logs "Refunded"', async () => {
    const before = wallet(DEMO_USERS.pro).balance;
    const r = await createGeneration(user(DEMO_USERS.pro), videoBody);
    if (!r.ok) throw new Error(r.code);
    finish(r.generation.externalId!, true);
    const g = await refreshGeneration(r.generation);
    expect(g.status).toBe('failed');
    expect(g.refunded).toBe(true);
    expect(wallet(DEMO_USERS.pro).balance).toBe(before);
    expect(wallet(DEMO_USERS.pro).held).toBe(0);
    const refund = getDb().ledger.find((l) => l.ref === g.id && l.kind === 'refund');
    expect(refund?.amount).toBe(g.cost);
    expect(refund?.description).toMatch(/^Refunded/);
    // idempotent: refreshing again does not refund twice
    await refreshGeneration(g);
    expect(getDb().ledger.filter((l) => l.ref === g.id && l.kind === 'refund')).toHaveLength(1);
  });

  it('blocks a generation when credits are insufficient (402) and charges nothing', async () => {
    const w = wallet(DEMO_USERS.free);
    w.balance = 3;
    const r = await createGeneration(user(DEMO_USERS.free), videoBody);
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.status).toBe(402); expect(r.code).toBe('insufficient_credits'); expect(r.needed).toBeGreaterThan(3); }
    expect(w.balance).toBe(3);
    expect(w.held).toBe(0);
  });

  it('capture and release are idempotent', () => {
    const uid = DEMO_USERS.pro;
    const start = wallet(uid).balance;
    reserve(uid, 10, 'gen_x', 'test');
    release('gen_x', 'test');
    release('gen_x', 'test');
    capture('gen_x');
    expect(wallet(uid).balance).toBe(start);
  });

  it('never overdraws under many concurrent reservations', async () => {
    const uid = DEMO_USERS.pro;
    wallet(uid).balance = 100;
    const attempts = Array.from({ length: 50 }, (_, i) => Promise.resolve().then(() => {
      try { reserve(uid, 7, `gen_c${i}`, 'race'); return true; } catch (e) { if (e instanceof CreditError) return false; throw e; }
    }));
    const ok = (await Promise.all(attempts)).filter(Boolean).length;
    expect(ok).toBe(14); // floor(100 / 7)
    expect(wallet(uid).balance).toBe(100 - 14 * 7);
    expect(wallet(uid).balance).toBeGreaterThanOrEqual(0);
  });

  it('only admin adjustments may deduct', () => {
    expect(() => grant(DEMO_USERS.pro, -5, 'bonus', 'x')).toThrow(CreditError);
    const before = wallet(DEMO_USERS.pro).balance;
    grant(DEMO_USERS.pro, -5, 'admin_adjust', 'correction');
    expect(wallet(DEMO_USERS.pro).balance).toBe(before - 5);
  });
});

describe('input safety', () => {
  it('voice cloning is refused without explicit consent (server-side)', async () => {
    const body = { tool: 'audio.clone', prompt: 'hello', params: { model: 'eleven-flash-v2-5', chars: 5 } };
    const r = await createGeneration(user(DEMO_USERS.pro), body);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('consent_required');
    const ok = await createGeneration(user(DEMO_USERS.pro), { ...body, params: { ...body.params, consent: true } });
    expect(ok.ok).toBe(true);
  });

  it("asset:<id> inputs resolve only to the caller's own assets", async () => {
    const db = getDb();
    const mine = [...db.assets.values()].find((a) => a.userId === DEMO_USERS.pro && !a.trashedAt)!;
    const foreign = { ...mine, id: 'ast_foreign', userId: DEMO_USERS.free };
    db.assets.set(foreign.id, foreign);
    const base = { tool: 'edit.image', prompt: '', params: { tool: 'upscale-image', scale: 2 } };
    const bad = await createGeneration(user(DEMO_USERS.pro), { ...base, inputs: [{ kind: 'image', url: `asset:${foreign.id}` }] });
    expect(bad.ok).toBe(false);
    const good = await createGeneration(user(DEMO_USERS.pro), { ...base, inputs: [{ kind: 'image', url: `asset:${mine.id}` }] });
    if (!good.ok) throw new Error(good.code + ' ' + good.message);
    expect(good.generation.inputs?.[0].url).toBe(mine.url);
  });
});

describe('admin price overrides', () => {
  it('browser preview and server charge agree after an admin price change', async () => {
    const { quote, applyPriceOverride } = await import('@/config/pricing');
    const { serverQuote, planCtx } = await import('@/lib/server/credits');
    getDb().modelOverrides.set('seedance-1-lite', { perUnit: 9 });
    const params = { model: 'seedance-1-lite', duration: 8, resolution: '1080p', aspectRatio: '16:9', sound: true };
    const server = serverQuote(DEMO_USERS.pro, 'video.create', params).total;
    const preview = applyPriceOverride(quote('video.create', params, planCtx(DEMO_USERS.pro)), 'seedance-1-lite', { perUnit: 9 }).total;
    expect(preview).toBe(server);
    expect(server).toBeGreaterThan(quote('video.create', params, planCtx(DEMO_USERS.pro)).total);
  });
});
