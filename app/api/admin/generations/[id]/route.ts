import { z } from 'zod';
import { fail, ok, latency, readJson, withAdmin } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { createGeneration, refreshGeneration } from '@/lib/server/jobs';
import { adminRefund, CreditError } from '@/lib/server/credits';
import { getModel } from '@/lib/catalog/models';
import { adminGeneration, audit } from '@/lib/server/admin';
import { isRealData } from '@/lib/env';
import { adminCancelGeneration, adminGetGeneration, adminRefundGeneration, adminRetryGeneration } from '@/lib/server/gen/admin';

type Ctx = { params: Promise<{ id: string }> };

export const GET = withAdmin<Ctx>(async (_admin, _req, { params }) => {
  const { id } = await params;
  if (isRealData()) {
    const d = await adminGetGeneration(id);
    return d ? ok(d) : fail(404, 'not_found');
  }
  const gen = getDb().generations.get(id);
  if (!gen) return fail(404, 'not_found');
  await refreshGeneration(gen);
  const ledger = getDb().ledger.filter((l) => l.ref === id);
  return ok({ generation: adminGeneration(gen), ledger });
}, { real: true });

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('retry'), reason: z.string().trim().max(300).optional() }),
  z.object({ action: z.literal('refund'), reason: z.string().trim().min(3, 'A written reason is required').max(300) }),
  z.object({ action: z.literal('cancel'), reason: z.string().trim().max(300).optional() }),
]);

/**
 * POST /api/admin/generations/:id
 *  { action: 'retry' }            — re-submit a failed/canceled job for its owner (priced by the server, normal reserve/capture/refund).
 *  { action: 'refund', reason }   — manual refund of a succeeded generation (ledger 'refund'); idempotent.
 */
export const POST = withAdmin<Ctx>(async (admin, req, { params }) => {
  const { id } = await params;
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  if (isRealData()) {
    const a = parsed.data;
    const r = a.action === 'refund' ? await adminRefundGeneration(admin, id, a.reason)
      : a.action === 'retry' ? await adminRetryGeneration(admin, id, a.reason)
      : await adminCancelGeneration(admin, id, a.reason);
    return r.ok ? ok({ generation: r.generation }) : fail(r.status, r.code, r.message);
  }
  await latency();
  const db = getDb();
  const gen = db.generations.get(id);
  if (!gen) return fail(404, 'not_found');
  if (parsed.data.action === 'cancel') return fail(409, 'not_running', 'Use the owner cancel in demo mode');

  if (parsed.data.action === 'retry') {
    if (gen.status !== 'failed' && gen.status !== 'canceled') return fail(409, 'not_retryable', 'Only failed or canceled generations can be retried');
    const owner = db.users.get(gen.userId);
    if (!owner || owner.status !== 'active') return fail(409, 'user_inactive', 'The owner account is not active');
    const tool = adminGeneration(gen).tool; // seeded rows may lack `tool`; adminGeneration infers it from the model
    const p: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(gen.params)) if (v !== undefined && v !== null) p[k] = v;
    if (getModel(gen.model) && p.model === undefined) p.model = gen.model;
    if ((tool === 'audio.tts' || tool === 'audio.clone') && p.chars === undefined) p.chars = Math.max(1, Math.min(5000, gen.prompt.length));
    if (tool === 'mstudio.ad' && p.adType === undefined) p.adType = 'ugc';
    const res = await createGeneration(owner, { tool, prompt: gen.prompt, negativePrompt: gen.negativePrompt, params: p, inputs: gen.inputs, projectId: gen.projectId });
    if (!res.ok) return fail(res.status, res.code, res.message);
    audit(admin, 'generation.retry', gen.id, `→ ${res.generation.id} · ✦ ${res.generation.cost}${parsed.data.reason ? ` · ${parsed.data.reason}` : ''}`);
    return ok({ generation: adminGeneration(res.generation) });
  }

  // refund
  if (gen.status !== 'succeeded') return fail(409, 'not_refundable', 'Failed and canceled generations are refunded automatically');
  if (gen.refunded) return fail(409, 'already_refunded', 'This generation was already refunded');
  try {
    const r = adminRefund(gen.userId, gen.cost, gen.id, `Refunded · ${parsed.data.reason}`);
    gen.refunded = true;
    if (r.duplicate) return fail(409, 'already_refunded', 'This generation was already refunded');
    audit(admin, 'generation.refund', gen.id, `✦ ${gen.cost} → ${gen.userId} · ${parsed.data.reason}`);
    return ok({ generation: adminGeneration(gen), entry: r.entry });
  } catch (e) {
    if (e instanceof CreditError) return fail(400, e.code, e.message);
    throw e;
  }
}, { real: true });
