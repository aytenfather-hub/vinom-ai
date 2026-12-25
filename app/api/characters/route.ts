import { fail, findClientPriceKey, latency, ok, readJson, withUser } from '@/lib/server/http';
import { createCharacter, listCharacters, trainingInfo } from '@/lib/server/characters';
import { isRealData } from '@/lib/env';
import { createRealCharacter, listRealCharacters } from '@/lib/server/gen/characters-real';
import { charactersOn } from '@/lib/server/gen/characters-gate';
import { rateLimit } from '@/lib/server/rate-limit';

/** GET /api/characters → { items: Character[] } (caller's own only). */
export const GET = withUser(async (user) => {
  if (isRealData()) return ok({ items: (await charactersOn(user)) ? await listRealCharacters(user.id) : [] });
  await latency(80, 220);
  const items = await listCharacters(user);
  return ok({ items });
}, { real: true });

/**
 * POST /api/characters
 * Real: { name, handle, description?, assetIds: uuid[3..10] (the caller's own library images), consent: true }
 *   → 201 { character, training: null } — saving is free; each image made with @handle is priced by its model.
 * Demo: { name, handle, description?, images: string[5..20], consent: true } → 201 { character, training }.
 * Errors: 400 consent_required | invalid_body | invalid_images | handle_invalid | client_cost_forbidden, 409 handle_taken,
 *         402 insufficient_credits { needed, balance } (demo), 429 rate_limited | concurrency_limit.
 */
export const POST = withUser(async (user, req) => {
  const body = await readJson(req);
  const bad = findClientPriceKey(body);
  if (bad) return fail(400, 'client_cost_forbidden', `Field "${bad}" is not allowed: cost is computed by the server.`);
  if (isRealData()) {
    if (!(await charactersOn(user))) return fail(503, 'coming_soon', 'Coming soon');
    if (!(await rateLimit('characters:user', user.id))) return fail(429, 'rate_limited', 'Too many requests. Wait a moment.');
    const r = await createRealCharacter(user.id, body);
    return r.ok ? ok({ character: r.data.character, training: null }, { status: 201 }) : fail(r.status, r.code, r.message);
  }
  await latency(200, 450);
  const res = await createCharacter(user, body);
  if (!res.ok) {
    if (res.needed !== undefined) return Response.json({ error: { code: res.code, message: res.message, needed: res.needed, balance: res.balance } }, { status: res.status });
    return fail(res.status, res.code, res.message);
  }
  return ok({ character: res.character, training: trainingInfo(res.character) }, { status: 201 });
}, { real: true });
