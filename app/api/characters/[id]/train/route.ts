import { fail, findClientPriceKey, latency, ok, owned, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { startTraining, trainingInfo } from '@/lib/server/characters';

type Ctx = { params: Promise<{ id: string }> };

/** POST /api/characters/:id/train — retry training after a failure (new server-priced generation). → { character, training } */
export const POST = withUser<Ctx>(async (user, req, { params }) => {
  await latency(150, 300);
  const { id } = await params;
  const ch = getDb().characters.get(id);
  if (!owned(ch, user)) return fail(404, 'not_found');
  if (findClientPriceKey(await readJson(req))) return fail(400, 'client_cost_forbidden');
  if (ch.status === 'training') return fail(409, 'already_training');
  if (ch.status === 'ready') return fail(409, 'already_ready');
  const res = await startTraining(user, ch);
  if (!res.ok) {
    if (res.needed !== undefined) return Response.json({ error: { code: res.code, message: res.message, needed: res.needed, balance: res.balance } }, { status: res.status });
    return fail(res.status, res.code, res.message);
  }
  return ok({ character: ch, training: trainingInfo(ch) });
});
