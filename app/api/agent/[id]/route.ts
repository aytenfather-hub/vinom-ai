import { fail, findClientPriceKey, latency, ok, owned, readJson, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { deleteConversation, getConversation, patchBody, patchConversation } from '@/lib/server/agent';
import { deleteConversationReal, getConversationReal, patchConversationReal } from '@/lib/server/agent-real';

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/agent/:id → { conversation } (404 if not the owner). */
export const GET = withUser<Ctx>(async (user, _req, { params }) => {
  const { id } = await params;
  const c = isRealData() ? await getConversationReal(user.id, id) : getConversation(id);
  if (!c || !owned(c, user)) return fail(404, 'not_found');
  return ok({ conversation: c });
}, { real: true });

/**
 * PATCH /api/agent/:id { language?: 'ar'|'en'|'none', shots?: {id,prompt,model,duration}[] (omit a shot to remove it),
 *                         runs?: { [shotId]: generationId } } → { conversation } (every shot re-quoted on the server).
 */
export const PATCH = withUser<Ctx>(async (user, req, { params }) => {
  const { id } = await params;
  const raw = await readJson(req);
  if (findClientPriceKey(raw)) return fail(400, 'client_cost_forbidden', 'Cost is computed by the server.');
  const parsed = patchBody.safeParse(raw);
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  if (isRealData()) {
    const res = await patchConversationReal(user, id, parsed.data);
    if (!res.ok) return fail(res.status, res.code);
    return ok({ conversation: res.conversation });
  }
  await latency(80, 200);
  const c = getConversation(id);
  if (!owned(c, user)) return fail(404, 'not_found');
  const res = patchConversation(user, c, parsed.data);
  if (!res.ok) return fail(res.status, res.code);
  return ok({ conversation: c });
}, { real: true });

/** DELETE /api/agent/:id → { ok: true } */
export const DELETE = withUser<Ctx>(async (user, _req, { params }) => {
  const { id } = await params;
  if (isRealData()) return (await deleteConversationReal(user.id, id)) ? ok({ ok: true }) : fail(404, 'not_found');
  const c = getConversation(id);
  if (!owned(c, user)) return fail(404, 'not_found');
  deleteConversation(id);
  return ok({ ok: true });
}, { real: true });
