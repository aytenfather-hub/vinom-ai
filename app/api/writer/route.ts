import { z } from 'zod';
import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { rateLimit } from '@/lib/server/rate-limit';
import { createServiceClient } from '@/lib/supabase/admin';
import { getDb } from '@/lib/server/db';
import { claudeUserBudgetLeft, EnhanceError, featureOn, writeCaption } from '@/lib/server/gen/agents';

/**
 * Writer (agent.writer): a caption and hashtags for one of the caller's own finished generations, from its prompt.
 * Free for users, limited per day and by the per-user Claude budget. Body: { generationId, lang: 'ar' | 'en' }.
 */
const Body = z.object({ generationId: z.string().min(1).max(64), lang: z.enum(['ar', 'en']) });

export const POST = withUser(async (user, req) => {
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', parsed.error.issues[0]?.message);
  const { generationId, lang } = parsed.data;
  if (isRealData()) {
    if (!(await featureOn('agent.writer'))) return fail(503, 'coming_soon', 'Coming soon');
    if (!/^[0-9a-f-]{36}$/i.test(generationId)) return fail(404, 'not_found');
    const { data: g } = await createServiceClient().from('generations').select('prompt, tool, status').eq('id', generationId).eq('user_id', user.id).maybeSingle();
    if (!g || g.status !== 'succeeded') return fail(404, 'not_found');
    if (!(await rateLimit('writer:user', user.id)) || (await claudeUserBudgetLeft(user.id)) <= 0) return fail(429, 'writer_limit', 'You have used today’s captions.');
    try {
      return ok(await writeCaption(user.id, { prompt: String(g.prompt ?? ''), kind: String(g.tool).split('.')[0], lang }));
    } catch (e) {
      const code = e instanceof EnhanceError ? e.code : 'unavailable';
      if (code === 'refused') return fail(422, 'prompt_blocked', 'This prompt is not allowed by our usage policy.');
      return fail(503, code === 'spend_cap' ? 'capacity_reached' : 'writer_unavailable', 'Captions are unavailable right now.');
    }
  }
  await latency(500, 900);
  const g = getDb().generations.get(generationId);
  if (!g || g.userId !== user.id) return fail(404, 'not_found');
  return ok(lang === 'ar'
    ? { caption: 'لحظة صنعناها بالخيال ✨ شو رأيكم؟', hashtags: ['ڤينوم', 'ذكاء_اصطناعي', 'تصميم', 'إبداع', 'محتوى'], demo: true }
    : { caption: 'Made from a single idea ✨ What do you think?', hashtags: ['VINOM', 'AIart', 'design', 'creative', 'content'], demo: true });
}, { real: true });
