import { fail, findClientPriceKey, latency, ok, readJson, withUser } from '@/lib/server/http';
import { createCharacter, listCharacters, trainingInfo } from '@/lib/server/characters';
import { isRealData } from '@/lib/env';

/** GET /api/characters → { items: Character[] } (caller's own only; training status refreshed). */
export const GET = withUser(async (user) => {
  // Real accounts: characters are trained by fal.ai (step 2.4); until then nobody can have one,
  // so the page shows its empty state instead of an error.
  if (isRealData()) return ok({ items: [] });
  await latency(80, 220);
  const items = await listCharacters(user);
  return ok({ items });
}, { real: true });

/**
 * POST /api/characters
 * body: { name, handle, description?, images: string[5..20] (data:image/… or /samples/… URLs), consent: true }
 * → 201 { character, training } — training is a 'characters.train' generation (server-priced, credits reserved).
 * Errors: 400 consent_required | invalid_body | invalid_images | handle_invalid | client_cost_forbidden, 409 handle_taken,
 *         402 insufficient_credits { needed, balance }, 429 concurrency_limit.
 */
export const POST = withUser(async (user, req) => {
  await latency(200, 450);
  const body = await readJson(req);
  const bad = findClientPriceKey(body);
  if (bad) return fail(400, 'client_cost_forbidden', `Field "${bad}" is not allowed: cost is computed by the server.`);
  const res = await createCharacter(user, body);
  if (!res.ok) {
    if (res.needed !== undefined) return Response.json({ error: { code: res.code, message: res.message, needed: res.needed, balance: res.balance } }, { status: res.status });
    return fail(res.status, res.code, res.message);
  }
  return ok({ character: res.character, training: trainingInfo(res.character) }, { status: 201 });
});
