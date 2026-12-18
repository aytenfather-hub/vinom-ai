import { fail, findClientPriceKey, latency, ok, readJson, withUser } from '@/lib/server/http';
import { converse, listConversations, postBody } from '@/lib/server/agent';

/** GET /api/agent → { items: { id, title, stage, shotCount, totalCost, updatedAt, demo? }[] } (caller's own). */
export const GET = withUser(async (user) => {
  await latency(60, 160);
  return ok({ items: listConversations(user) });
});

/**
 * POST /api/agent — talk to the (scripted) AI Director.
 *   { text }                              → start a conversation with an idea
 *   { conversationId, choice: {group,value} } → answer a quick-reply chip (format | duration | style)
 *   { conversationId, text }              → free-text answer, or a revision note once the plan exists ("restart" starts over)
 * → { conversation } with director messages (i18n keys) and, once planned, shots[] with server-quoted cost + totalCost.
 */
export const POST = withUser(async (user, req) => {
  await latency(450, 900); // "thinking"
  const raw = await readJson(req);
  if (findClientPriceKey(raw)) return fail(400, 'client_cost_forbidden', 'Cost is computed by the server.');
  const parsed = postBody.safeParse(raw);
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const res = converse(user, parsed.data);
  if (!res.ok) return fail(res.status, res.code);
  return ok({ conversation: res.conversation });
});
