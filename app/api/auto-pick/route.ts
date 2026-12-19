import { z } from 'zod';
import { fail, ok, readJson, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { rateLimit } from '@/lib/server/rate-limit';
import { claudeUserBudgetLeft, featureOn, moderatePrompt } from '@/lib/server/gen/agents';
import { autoPick } from '@/lib/server/gen/auto-pick';

/**
 * POST /api/auto-pick — «تلقائي ✨»: which model for this request, why, and its price. Free for users (Claude Haiku,
 * capped per user and per day). Behind the `studio.auto_pick` flag. It only suggests: the user still presses Generate.
 */
const Body = z.object({
  kind: z.enum(['image', 'video']),
  prompt: z.string().max(2000).default(''),
  hasImage: z.boolean().default(false),
  hasEnd: z.boolean().default(false),
  sound: z.boolean().default(false),
  locale: z.enum(['ar', 'en']).default('ar'),
});

export const POST = withUser(async (user, req) => {
  if (!isRealData() || !(await featureOn('studio.auto_pick'))) return fail(503, 'coming_soon', 'Coming soon');
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_body', 'Invalid request');
  const need = parsed.data;
  if (!need.prompt.trim() && !need.hasImage) return fail(400, 'prompt_required', 'Write an idea first.');
  if (!(await rateLimit('auto:user', user.id)) || (await claudeUserBudgetLeft(user.id)) <= 0) return fail(429, 'auto_limit', 'You have used today’s automatic picks.');
  if (need.prompt.trim()) {
    const mod = await moderatePrompt(user.id, need.prompt);
    if (!mod.allowed) return fail(422, 'prompt_blocked', 'This prompt is not allowed by our usage policy.');
  }
  const pick = await autoPick(user.id, need);
  if (!pick) return fail(404, 'no_model', 'No model can do this request right now.');
  return ok(pick);
}, { real: true });
