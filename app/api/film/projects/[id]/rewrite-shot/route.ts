import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { ensureFilm, loadFilm } from '@/lib/server/film';
import { filmOpenFor, getFilmReal } from '@/lib/server/film-real';
import { rewriteShotReal, rewriteShotDemo } from '@/lib/server/film-script';
import { rateLimit } from '@/lib/server/rate-limit';
import { featureOn } from '@/lib/server/gen/agents';
import { isRealData } from '@/lib/env';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ shotId: z.string().max(64), note: z.string().trim().max(300).optional() });

/**
 * POST { shotId, note? } → { shot: { prompt, camera, shotType } } — film.script_v2: a new version of one shot that fits
 * its scene and neighbours. Free for the person (one cheap Claude call, logged in ai_usage); 30 an hour. The editor
 * applies it and saves as usual, so nothing here writes the film.
 */
export const POST = withUser<Ctx>(async (user, req, { params }) => {
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const { id } = await params;
  if (isRealData()) {
    if (!(await filmOpenFor(user))) return fail(404, 'not_found');
    if (user.role !== 'admin' && !(await featureOn('film.script_v2'))) return fail(404, 'not_found');
    const film = await getFilmReal(user, id);
    if (!film) return fail(404, 'not_found');
    if (!(await rateLimit('film:rewrite', user.id))) return fail(429, 'rate_limited', 'Too many rewrites. Try again in a while.');
    const r = await rewriteShotReal(user.id, film.data, parsed.data.shotId, parsed.data.note);
    return r.ok ? ok({ shot: r.shot }) : fail(r.status, r.code);
  }
  await latency(300, 700);
  const p = await loadFilm(user, params);
  if (!p) return fail(404, 'not_found');
  const r = rewriteShotDemo(ensureFilm(p, 'en'), parsed.data.shotId, parsed.data.note);
  return r.ok ? ok({ shot: r.shot }) : fail(r.status, r.code);
}, { real: true });
