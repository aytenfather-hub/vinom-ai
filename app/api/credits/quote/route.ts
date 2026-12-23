import { fail, ok, readJson, withUser, findClientPriceKey } from '@/lib/server/http';
import { serverQuote } from '@/lib/server/credits';
import { PricingError, quote } from '@/config/pricing';
import { getPlan } from '@/config/plans';
import { isRealData } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import { liveCatalog } from '@/lib/server/gen/catalog';
import { effectivePlanId, PLAN_COLUMNS } from '@/lib/plan-grant';

/** Server-side quote (authoritative). Body: { tool, params } */
export const POST = withUser(async (user, req) => {
  const body = await readJson<{ tool?: string; params?: unknown }>(req);
  const bad = findClientPriceKey(body);
  if (bad) return fail(400, 'client_cost_forbidden', `Field "${bad}" is not allowed`);
  try {
    if (isRealData()) {
      // live prices (pricing_rules) and the caller's plan: the same numbers start_generation will charge
      const live = await liveCatalog();
      const slug = (body.params as { model?: unknown } | null)?.model;
      const lm = typeof slug === 'string' ? live.models[slug] : undefined;
      if (lm && (!lm.enabled || lm.comingSoon)) return fail(400, 'unknown_model', 'Model is disabled');
      const { data: sub } = await createServiceClient().from('subscriptions').select(PLAN_COLUMNS).eq('user_id', user.id).maybeSingle();
      const plan = getPlan(effectivePlanId(sub));
      return ok(quote(String(body.tool ?? ''), body.params ?? {}, { planId: plan.id, planMaxResolution: plan.maxResolution, planBoostIncluded: plan.boostSpeed }, live.table));
    }
    return ok(serverQuote(user.id, String(body.tool ?? ''), body.params ?? {}));
  } catch (e) {
    if (e instanceof PricingError) return fail(e.code === 'resolution_locked' || e.code === 'model_locked' ? 402 : 400, e.code, e.message);
    throw e;
  }
}, { real: true });
