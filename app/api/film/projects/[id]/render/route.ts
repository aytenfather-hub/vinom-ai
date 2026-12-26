import { fail, ok, readJson, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { getFilmReal } from '@/lib/server/film-real';
import { filmAudioAllowed, filmSfxAllowed } from '@/lib/server/film-flags';
import { audioPlan, checkReady, filmEditOn, filmRenderFile, latestFilmRender, RenderError, startFilmRender } from '@/lib/server/film-render';
import { FILM_MAX_SEC } from '@/lib/server/compose/film-args';

type Ctx = { params: Promise<{ id: string }> };
export const dynamic = 'force-dynamic';

/** The film exists, is the caller's, and the switch is on for them (film.live and film.edit). */
async function gate(user: Parameters<typeof filmEditOn>[0], params: Ctx['params']) {
  if (!isRealData()) return null;
  if (!(await filmEditOn(user))) return null; // film.live + film.edit: the same answer the browser gets in /api/me
  const { id } = await params;
  const film = await getFilmReal(user, id);
  return film ? { id, film } : null;
}

/**
 * GET → { render, ready: { missing, seconds, limit } } — the last «join the film» of this film and whether it can start.
 * GET ?download=1 → the finished MP4 from our own site, with its name (a storage link cannot force a file name).
 */
export const GET = withUser<Ctx>(async (user, req, { params }) => {
  const g = await gate(user, params);
  if (!g) return fail(404, 'not_found');
  if (new URL(req.url).searchParams.get('download') === '1') {
    const f = await filmRenderFile(user, g.id);
    if (!f) return fail(404, 'not_found', 'The film file is not ready');
    const name = `${f.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'film'}.mp4`;
    return new Response(f.bytes as unknown as BodyInit, {
      headers: {
        'content-type': 'video/mp4', 'content-length': String(f.bytes.byteLength), 'cache-control': 'private, no-store',
        'content-disposition': `attachment; filename="film.mp4"; filename*=UTF-8''${encodeURIComponent(name)}`,
      },
    });
  }
  const [render, ready, audioOn, sfxOn] = await Promise.all([latestFilmRender(user, g.id), checkReady(user.id, g.film.data), filmAudioAllowed(user).catch(() => false), filmSfxAllowed(user).catch(() => false)]);
  // film.audio: what of the sound goes in (music, lines made / not made / still being made); film.sfx: the effects
  const a = audioOn ? await audioPlan(user.id, g.film.data, sfxOn) : null;
  const audio = a ? { music: a.music, lines: a.lines.length, unmade: a.unmade, pending: a.pending, subtitles: a.subtitles, sfx: sfxOn ? a.sfx.length : undefined, sfxUnmade: sfxOn ? a.sfxUnmade : undefined } : null;
  return ok({ render, ready: { missing: ready.missing, seconds: ready.seconds, shots: ready.shots.length, limit: FILM_MAX_SEC, audio } });
}, { real: true });

/** POST { title, titleText?, end, endText?, fades, locale } → { render } — free: no credits are taken, ever. */
export const POST = withUser<Ctx>(async (user, req, { params }) => {
  const g = await gate(user, params);
  if (!g) return fail(404, 'not_found');
  try {
    const render = await startFilmRender(user, g.id, await readJson(req).catch(() => ({})));
    return ok({ render }, { status: 202 });
  } catch (e) {
    if (e instanceof RenderError) return fail(e.status, e.code, e.detail ?? e.code);
    if (e instanceof Error && e.name === 'ZodError') return fail(400, 'invalid_body');
    throw e;
  }
}, { real: true });
