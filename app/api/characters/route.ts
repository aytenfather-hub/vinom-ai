import { fail, findClientPriceKey, latency, ok, readJson, withUser } from '@/lib/server/http';
import { createCharacter, demoCharacterLimit, listCharacters, trainingInfo } from '@/lib/server/characters';
import { nextCharacterPlan } from '@/config/plans';
import { isRealData } from '@/lib/env';
import { createRealCharacter, listRealCharacters, realCharacterLimit } from '@/lib/server/gen/characters-real';
import { charactersOn } from '@/lib/server/gen/characters-gate';
import { rateLimit } from '@/lib/server/rate-limit';

/** The plan's saved-character limit as the page shows it: used / limit, and which plan saves more. */
const limitView = (l: { used: number; limit: number; planId: string }) => {
  const next = nextCharacterPlan(l.planId);
  return { used: l.used, limit: l.limit, plan: l.planId, nextPlan: next?.plan ?? null, nextLimit: next?.limit ?? null };
};

/** A refusal with the extra fields the page needs (the limit, the plan that saves more). */
const failWith = (status: number, code: string, message: string, extra?: Record<string, unknown>) =>
  Response.json({ error: { code, message, ...(extra ?? {}) } }, { status });

/** GET /api/characters → { items: Character[], limit: { used, limit, plan, nextPlan, nextLimit } } (caller's own only). */
export const GET = withUser(async (user) => {
  if (isRealData()) {
    if (!(await charactersOn(user))) return ok({ items: [], limit: null });
    const [items, lim] = await Promise.all([listRealCharacters(user.id), realCharacterLimit(user.id)]);
    return ok({ items, limit: limitView(lim) });
  }
  await latency(80, 220);
  const items = await listCharacters(user);
  return ok({ items, limit: limitView(demoCharacterLimit(user)) });
}, { real: true });

/**
 * POST /api/characters
 * Real: { name, handle, description?, assetIds: uuid[3..10] (the caller's own library images), consent: true }
 *   → 201 { character, training: null } — saving is free; each image made with @handle is priced by its model.
 * Demo: { name, handle, description?, images: string[5..20], consent: true } → 201 { character, training }.
 * Errors: 400 consent_required | invalid_body | invalid_images | handle_invalid | client_cost_forbidden, 409 handle_taken,
 *         402 insufficient_credits { needed, balance } (demo), 403 character_limit { limit, used, plan, nextPlan, nextLimit },
 *         429 rate_limited | concurrency_limit.
 */
export const POST = withUser(async (user, req) => {
  const body = await readJson(req);
  const bad = findClientPriceKey(body);
  if (bad) return fail(400, 'client_cost_forbidden', `Field "${bad}" is not allowed: cost is computed by the server.`);
  if (isRealData()) {
    if (!(await charactersOn(user))) return fail(503, 'coming_soon', 'Coming soon');
    if (!(await rateLimit('characters:user', user.id))) return fail(429, 'rate_limited', 'Too many requests. Wait a moment.');
    const r = await createRealCharacter(user.id, body);
    return r.ok ? ok({ character: r.data.character, training: null }, { status: 201 }) : failWith(r.status, r.code, r.message, r.extra);
  }
  await latency(200, 450);
  const res = await createCharacter(user, body);
  if (!res.ok) {
    if (res.needed !== undefined) return Response.json({ error: { code: res.code, message: res.message, needed: res.needed, balance: res.balance } }, { status: res.status });
    return failWith(res.status, res.code, res.message, res.extra);
  }
  return ok({ character: res.character, training: trainingInfo(res.character) }, { status: 201 });
}, { real: true });
