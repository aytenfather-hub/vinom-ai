import { z } from 'zod';
import { fail, ok, readJson, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { rateLimit } from '@/lib/server/rate-limit';
import { claudeUserBudgetLeft, EnhanceError, featureOn, moderatePrompt, SONG_DIALECTS, SONG_TEMPLATES, writeSong } from '@/lib/server/gen/agents';

/** POST /api/songs/lyrics { idea, template, dialect } → { title, style, lyrics } (Claude Haiku; free for users, capped). */
const Body = z.object({ idea: z.string().trim().min(2).max(800), template: z.enum(SONG_TEMPLATES), dialect: z.enum(SONG_DIALECTS) });

export const POST = withUser(async (user, req) => {
  if (!isRealData() || !(await featureOn('studio.songs'))) return fail(503, 'coming_soon', 'Coming soon');
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', 'Write a short idea for the song.');
  if (!(await rateLimit('song:user', user.id)) || (await claudeUserBudgetLeft(user.id)) <= 0) return fail(429, 'song_limit', 'You have used today’s song writing.');
  const mod = await moderatePrompt(user.id, parsed.data.idea);
  if (!mod.allowed) return fail(422, 'prompt_blocked', 'This idea is not allowed by our usage policy.');
  try {
    return ok(await writeSong(user.id, parsed.data));
  } catch (e) {
    if (e instanceof EnhanceError) return fail(e.code === 'refused' ? 422 : 503, e.code, e.code === 'refused' ? 'This idea is not allowed.' : 'Song writing is busy, try again shortly.');
    throw e;
  }
}, { real: true });
