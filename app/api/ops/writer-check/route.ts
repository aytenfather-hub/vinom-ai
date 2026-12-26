import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { fail, ok } from '@/lib/server/http';
import { stagingOnlyAllowed } from '@/lib/server/staging-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { writeFilmScriptV2 } from '@/lib/server/gen/agents';
import { assumedCulture, cleanTitle, PLAN_V2 } from '@/lib/film-storyboard';
import { directorPhrase, STYLE_TO_DIRECTOR } from '@/lib/film-director';
import type { Json } from '@/lib/supabase/types';

/**
 * Staging only: run the real film screenwriter on a few ideas and return what it wrote, to check its rules (no
 * assumed nationality or local dress, joined shots, short titles) on the real model. Nothing is saved as a film and
 * nobody is charged credits (the writer's own cost goes to the usual Anthropic spend cap, under the token's user).
 * Opened by a one-time token: app_settings `ops.writer_check` = { hash: sha256(token), expiresAt, left, userId },
 * written with the service role only; each idea uses one of `left`; the result is kept in `ops.writer_check.result`.
 */
const Body = z.object({ token: z.string().min(20).max(200), ideas: z.array(z.string().min(3).max(600)).min(1).max(3), length: z.union([z.literal(15), z.literal(30)]).default(30) });
type Setting = { hash: string; expiresAt: string; left: number; userId: string };

const sha = (s: string) => createHash('sha256').update(s).digest();

export async function POST(req: Request) {
  // staging only: APP_ENV must be "staging" AND no live address (lib/server/staging-only.ts, tested)
  if (!stagingOnlyAllowed(req)) return fail(404, 'not_found');
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, 'bad_request');
  const db = createServiceClient();
  const { data } = await db.from('app_settings').select('value').eq('key', 'ops.writer_check').maybeSingle();
  const st = data?.value as Setting | null;
  if (!st?.hash || !st.userId || Date.parse(st.expiresAt) < Date.now() || (st.left ?? 0) < parsed.data.ideas.length) return fail(401, 'unauthorized');
  const want = Buffer.from(st.hash, 'hex');
  const got = sha(parsed.data.token);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return fail(401, 'unauthorized');
  // use up the runs before calling the writer, so a token cannot be replayed in parallel
  await db.from('app_settings').update({ value: { ...st, left: st.left - parsed.data.ideas.length } as unknown as Json }).eq('key', 'ops.writer_check');

  const plan = PLAN_V2[parsed.data.length];
  const look = directorPhrase(STYLE_TO_DIRECTOR.cinematic ?? {});
  const results = [];
  for (const idea of parsed.data.ideas) {
    try {
      const s = await writeFilmScriptV2(st.userId, { idea, scenes: plan.scenes, perScene: plan.perScene, look, mainCharacter: null });
      const texts = [...s.cast.map((c) => c.description), ...s.scenes.flatMap((sc) => sc.shots.map((x) => x.prompt))];
      results.push({
        idea,
        title_ar: s.film_title_ar, title_en: s.film_title_en, title_ok_ar: cleanTitle(s.film_title_ar) !== null,
        assumed: assumedCulture(idea, texts),
        cast: s.cast,
        scenes: s.scenes.map((sc) => ({ title: sc.title_en, location: sc.location, shots: sc.shots.map((x) => ({ action: x.action, prompt: x.prompt, ends_with: x.ends_with })) })),
      });
    } catch (e) {
      results.push({ idea, error: e instanceof Error ? e.message.slice(0, 120) : 'failed' });
    }
  }
  await db.from('app_settings').upsert({ key: 'ops.writer_check.result', value: { at: new Date().toISOString(), results } as unknown as Json });
  return ok({ results });
}
