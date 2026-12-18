import { latency, ok, readJson, withUser } from '@/lib/server/http';

/**
 * Prompt enhancer (mock). Phase 5: Claude rewrites the prompt (Arabic → professional English prompt).
 * Body: { prompt, kind: 'image'|'video'|'audio' }
 */
const IMAGE_SUFFIX = 'highly detailed, cinematic lighting, sharp focus, rich color grading, 35mm photography, depth of field';
const VIDEO_SUFFIX = 'smooth camera motion, cinematic lighting, natural physics, consistent subject, film grain, 24fps';
const AUDIO_SUFFIX = 'clear, warm, well-paced delivery';

export const POST = withUser(async (_user, req) => {
  await latency(700, 1400);
  const { prompt = '', kind = 'image' } = await readJson<{ prompt?: string; kind?: string }>(req);
  const base = String(prompt).trim().slice(0, 1500) || 'A striking scene';
  const isArabic = /[\u0600-\u06FF]/.test(base);
  const subject = isArabic ? `${base} — (translated) a striking scene as described` : base.replace(/\.$/, '');
  const suffix = kind === 'video' ? VIDEO_SUFFIX : kind === 'audio' ? AUDIO_SUFFIX : IMAGE_SUFFIX;
  return ok({ prompt: `${subject}, ${suffix}`, demo: true });
});
