import { fail, ok, readJson, withUser, findClientPriceKey } from '@/lib/server/http';
import { serverQuote } from '@/lib/server/credits';
import { PricingError } from '@/config/pricing';

/** Server-side quote (authoritative). Body: { tool, params } */
export const POST = withUser(async (user, req) => {
  const body = await readJson<{ tool?: string; params?: unknown }>(req);
  const bad = findClientPriceKey(body);
  if (bad) return fail(400, 'client_cost_forbidden', `Field "${bad}" is not allowed`);
  try {
    return ok(serverQuote(user.id, String(body.tool ?? ''), body.params ?? {}));
  } catch (e) {
    if (e instanceof PricingError) return fail(400, e.code, e.message);
    throw e;
  }
});
