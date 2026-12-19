import { fail, findClientPriceKey, latency, ok, readJson, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { converse, listConversations, postBody } from '@/lib/server/agent';
import { converseReal, listConversationsReal } from '@/lib/server/agent-real';
import { rateLimit } from '@/lib/server/rate-limit';

/** GET /api/agent → { items: { id, title, stage, shotCount, totalCost, updatedAt, demo? }[] } (caller's own). */
export const GET = withUser(async (user) => {
  if (isRealData()) return ok({ items: await listConversationsReal(user.id) });
  await latency(60, 160);
  return ok({ items: listConversations(user) });
}, { real: true });

/**
 * POST /api/agent — talk to the AI Director.
 *   { text }                              → start a conversation with an idea
 *   { conversationId, choice: {group,value} } → answer a quick-reply chip (format | duration | style)
 *   { conversationId, text }              → free-text answer, or a revision note once the plan exists ("restart" starts over)
 * → { conversation } with director messages (i18n keys) and, once planned, shots[] with server-quoted cost + totalCost.
 * Real data: saved in agent_conversations; shot prompts written by Claude Haiku when agent.director is on.
 */
export const POST = withUser(async (user, req) => {
  const raw = await readJson(req);
  if (findClientPriceKey(raw)) return fail(400, 'client_cost_forbidden', 'Cost is computed by the server.');
  const parsed = postBody.safeParse(raw);
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  if (isRealData()) {
    if (!(await rateLimit('agent:user', user.id))) return fail(429, 'rate_limited', 'Too many messages. Try again in a few minutes.');
    const res = await converseReal(user, parsed.data);
    if (!res.ok) return fail(res.status, res.code);
    return ok({ conversation: res.conversation });
  }
  await latency(450, 900); // "thinking"
  const res = converse(user, parsed.data);
  if (!res.ok) return fail(res.status, res.code);
  return ok({ conversation: res.conversation });
}, { real: true });
