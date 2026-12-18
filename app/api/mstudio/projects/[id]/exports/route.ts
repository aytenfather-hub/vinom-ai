import { fail, latency, ok, readJson, withUser, findClientPriceKey } from '@/lib/server/http';
import { getDb, nowIso } from '@/lib/server/db';
import { createExport, ensureMarketing, exportSchema, toMProject, loadMarketing } from '@/lib/server/mstudio';
import { getPlan } from '@/config/plans';

type Ctx = { params: Promise<{ id: string }> };

/** POST { format, resolution, captions } — queues a (mock) render of the ad. Exports are included in the plan (no credits). */
export const POST = withUser<Ctx>(async (user, req, { params }) => {
  await latency();
  const p = await loadMarketing(user, params);
  if (!p) return fail(404, 'not_found');
  const raw = await readJson(req);
  if (findClientPriceKey(raw)) return fail(400, 'client_cost_forbidden');
  const parsed = exportSchema.safeParse(raw);
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const plan = getPlan(getDb().subscriptions.get(user.id)?.planId ?? 'free');
  if (parsed.data.resolution === '4K' && plan.maxResolution !== '4K') return fail(402, 'resolution_locked', '4K export requires a higher plan');
  const d = ensureMarketing(p, 'en');
  const exp = createExport(d, parsed.data);
  p.updatedAt = nowIso();
  return ok({ export: exp, project: toMProject(p, 'en') }, { status: 201 });
});
