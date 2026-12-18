import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { rateLimit } from '@/lib/server/rate-limit';
import { claudeUserBudgetLeft, enhancePrompt, EnhanceError, featureOn, moderatePrompt } from '@/lib/server/gen/agents';

/**
 * Prompt enhancer. Real mode: Claude Haiku 5.5 (agent.enhancer flag). Demo: a local mock.
 * Body: { prompt, kind: 'image'|'video'|'audio' }
 */
const IMAGE_SUFFIX = 'highly detailed, cinematic lighting, sharp focus, rich color grading, 35mm photography, depth of field';
const VIDEO_SUFFIX = 'smooth camera motion, cinematic lighting, natural physics, consistent subject, film grain, 24fps';
const AUDIO_SUFFIX = 'clear, warm, well-paced delivery';

export const POST = withUser(async (user, req) => {
  const { prompt = '', kind = 'image' } = await readJson<{ prompt?: string; kind?: string }>(req);
  if (isRealData()) {
    // Claude Haiku 5.5 rewrites the idea; free for users, limited per day and by the per-user Claude budget
    if (!(await featureOn('agent.enhancer'))) return fail(503, 'coming_soon', 'Coming soon');
    const text = String(prompt).trim().slice(0, 1500);
    if (!text) return fail(400, 'prompt_required', 'Write an idea first.');
    if (!(await rateLimit('enhance:user', user.id))) return fail(429, 'enhance_limit', 'You have used today’s prompt improvements.');
    if ((await claudeUserBudgetLeft(user.id)) <= 0) return fail(429, 'enhance_limit', 'You have used today’s prompt improvements.');
    const mod = await moderatePrompt(user.id, text);
    if (!mod.allowed) return fail(422, 'prompt_blocked', 'This prompt is not allowed by our usage policy.');
    const k = ['image', 'video', 'audio', 'music', 'sfx'].includes(String(kind)) ? String(kind) : 'image';
    try {
      return ok({ prompt: await enhancePrompt(user.id, text, k) });
    } catch (e) {
      const code = e instanceof EnhanceError ? e.code : 'unavailable';
      if (code === 'refused') return fail(422, 'prompt_blocked', 'This prompt is not allowed by our usage policy.');
      return fail(503, code === 'spend_cap' ? 'capacity_reached' : 'enhance_unavailable', 'Prompt improvement is unavailable right now.');
    }
  }
  await latency(700, 1400);
  const base = String(prompt).trim().slice(0, 1500) || 'A striking scene';
  const isArabic = /[\u0600-\u06FF]/.test(base);
  const subject = isArabic ? `${base} — (translated) a striking scene as described` : base.replace(/\.$/, '');
  const suffix = kind === 'video' ? VIDEO_SUFFIX : kind === 'audio' ? AUDIO_SUFFIX : IMAGE_SUFFIX;
  return ok({ prompt: `${subject}, ${suffix}`, demo: true });
}, { real: true });
