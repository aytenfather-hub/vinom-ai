import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { ensureFilm, loadFilm } from '@/lib/server/film';
import { getFilmReal } from '@/lib/server/film-real';
import { filmSfxAllowed } from '@/lib/server/film-flags';
import { suggestSfxDemo, suggestSfxReal } from '@/lib/server/film-script';
import { rateLimit } from '@/lib/server/rate-limit';
import { isRealData } from '@/lib/env';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ locale: z.enum(['ar', 'en']), shotIds: z.array(z.string().max(64)).max(60).optional() });

/**
 * POST { locale, shotIds? } → { items: [{ shotId, text, prompt }] } — film.sfx «اقترح أصوات»: the writer suggests one
 * sound per shot, in the customer's language (text) with the English description for the sound model (prompt).
 * Free for the customer (one cheap Claude call, logged in ai_usage); 20 an hour. Nothing is turned on or made here:
 * every suggestion arrives OFF, and the editor saves it with the film as usual.
 */
export const POST = withUser<Ctx>(async (user, req, { params }) => {
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const { id } = await params;
  const { locale, shotIds } = parsed.data;
  if (isRealData()) {
    if (!(await filmSfxAllowed(user))) return fail(404, 'not_found');
    const film = await getFilmReal(user, id);
    if (!film) return fail(404, 'not_found');
    if (!(await rateLimit('film:sfx', user.id))) return fail(429, 'rate_limited', 'Too many suggestions. Try again in a while.');
    const r = await suggestSfxReal(user.id, film.data, locale, shotIds);
    return r.ok ? ok({ items: r.items }) : fail(r.status, r.code);
  }
  await latency(400, 900);
  const p = await loadFilm(user, params);
  if (!p) return fail(404, 'not_found');
  const r = suggestSfxDemo(ensureFilm(p, locale), locale, shotIds);
  return r.ok ? ok({ items: r.items }) : fail(r.status, r.code);
}, { real: true });
