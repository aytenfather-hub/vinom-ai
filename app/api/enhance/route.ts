import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { isRealData } from '@/lib/env';
import { rateLimit } from '@/lib/server/rate-limit';
import { claudeUserBudgetLeft, enhancePrompt, enhanceSoundEffect, EnhanceError, featureOn, moderatePrompt } from '@/lib/server/gen/agents';
import { getBrandKit } from '@/lib/server/brain';
import { fitSentence, looksLikeMusic, scrubSfx, SFX_ENHANCE_MAX } from '@/lib/catalog/sfx';

/**
 * Prompt enhancer. Real mode: Claude Haiku 5.5 (agent.enhancer flag). Demo: a local mock.
 * Body: { prompt, kind: 'image'|'video'|'audio'|'music'|'sfx', seconds? }
 * Sound effects (kind 'sfx') have their own writer: the sound only, no names, ≤ 300 characters in full sentences,
 * the slider's length; `suggest: 'music'` when the idea is really a jingle or song (the studio offers the music tab).
 */
const IMAGE_SUFFIX = 'highly detailed, cinematic lighting, sharp focus, rich color grading, 35mm photography, depth of field';
const VIDEO_SUFFIX = 'smooth camera motion, cinematic lighting, natural physics, consistent subject, film grain, 24fps';
const AUDIO_SUFFIX = 'clear, warm, well-paced delivery';

export const POST = withUser(async (user, req) => {
  const { prompt = '', kind = 'image', seconds } = await readJson<{ prompt?: string; kind?: string; seconds?: number }>(req);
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
      if (k === 'sfx') {
        const kit = await getBrandKit(user.id).catch(() => null);
        const r = await enhanceSoundEffect(user.id, text, Number(seconds) || 3, kit?.name ? [kit.name] : []);
        return ok({ prompt: r.prompt, ...(r.music ? { suggest: 'music' } : {}) });
      }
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
  if (kind === 'sfx') {
    const sfx = fitSentence(scrubSfx(isArabic ? 'Clean, close-miked sound effect with natural room tone' : `${subject}, clean close-miked sound with natural room tone`), SFX_ENHANCE_MAX);
    return ok({ prompt: sfx, ...(looksLikeMusic(base) ? { suggest: 'music' } : {}), demo: true });
  }
  const suffix = kind === 'video' ? VIDEO_SUFFIX : kind === 'audio' || kind === 'music' ? AUDIO_SUFFIX : IMAGE_SUFFIX;
  return ok({ prompt: `${subject}, ${suffix}`, demo: true });
}, { real: true });
