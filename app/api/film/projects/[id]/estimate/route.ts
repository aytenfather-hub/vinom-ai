import { z } from 'zod';
import { fail, ok, readJson, withUser } from '@/lib/server/http';
import { ensureFilm, loadFilm } from '@/lib/server/film';
import { filmOpenFor, getFilmReal } from '@/lib/server/film-real';
import { serverQuote } from '@/lib/server/credits';
import { quote } from '@/config/pricing';
import { getPlan } from '@/config/plans';
import { effectivePlanId, PLAN_COLUMNS } from '@/lib/plan-grant';
import { liveCatalog } from '@/lib/server/gen/catalog';
import { maintenanceModels } from '@/lib/server/gen/provider-health';
import { createServiceClient } from '@/lib/supabase/admin';
import { models } from '@/lib/catalog/models';
import { cheapestDraft, estimateFilm, type EstimateModel, type QuoteFn } from '@/lib/film-estimate';
import { allShots, type FilmData } from '@/components/film/types';
import { isRealData } from '@/lib/env';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ shotIds: z.array(z.string().max(64)).max(200).optional() });
const FILM_VIDEO = models.filter((m) => m.kind === 'video' && !m.comingSoon && m.slug !== 'wan-animate');

/**
 * POST { shotIds? } → { rows, cheapestDraft, shots } — the price of generating these shots (default: all) with every
 * video model, as a draft (480p) and as the final, from the same quote() that charges (live prices, the person's plan).
 * Reads only; spends nothing.
 */
export const POST = withUser<Ctx>(async (user, req, { params }) => {
  const parsed = body.safeParse(await readJson(req).catch(() => ({})));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  let data: FilmData;
  let q: QuoteFn;
  let list: EstimateModel[];
  if (isRealData()) {
    if (!(await filmOpenFor(user))) return fail(404, 'not_found');
    const film = await getFilmReal(user, (await params).id);
    if (!film) return fail(404, 'not_found');
    data = film.data;
    const [live, maint, sub] = await Promise.all([
      liveCatalog(),
      maintenanceModels().catch(() => new Set<string>()),
      createServiceClient().from('subscriptions').select(PLAN_COLUMNS).eq('user_id', user.id).maybeSingle().then((r) => r.data),
    ]);
    const plan = getPlan(effectivePlanId(sub));
    q = (p) => quote('film.shot', p, { planId: plan.id, planMaxResolution: plan.maxResolution, planBoostIncluded: plan.boostSpeed }, live.table);
    list = FILM_VIDEO.filter((m) => { const lm = live.models[m.slug]; return !lm || (lm.enabled && !lm.comingSoon); })
      .map((m) => ({ slug: m.slug, name: m.name, resolutions: m.resolutions, available: !maint.has(m.slug) }));
  } else {
    const p = await loadFilm(user, params);
    if (!p) return fail(404, 'not_found');
    data = ensureFilm(p, 'en');
    q = (pp) => serverQuote(user.id, 'film.shot', pp);
    list = FILM_VIDEO.map((m) => ({ slug: m.slug, name: m.name, resolutions: m.resolutions, available: true }));
  }
  const want = parsed.data.shotIds ? new Set(parsed.data.shotIds) : null;
  const shots = allShots(data).filter((s) => !want || want.has(s.id));
  const rows = estimateFilm(shots.map((s) => s.duration), data.settings, list, q);
  return ok({ rows, cheapestDraft: cheapestDraft(rows)?.slug ?? null, shots: shots.length, seconds: shots.reduce((n, s) => n + s.duration, 0) });
}, { real: true });
