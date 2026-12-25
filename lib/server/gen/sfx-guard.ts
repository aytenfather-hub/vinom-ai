import 'server-only';
import { describeSoundEffect } from './agents';
import { getBrandKit } from '@/lib/server/brain';
import { namesIn, SFX_IDEA_EN, sfxIdeaFor, sfxProviderText } from '@/lib/catalog/sfx';

export type SfxSource = 'idea' | 'english' | 'ai' | 'raw';

/**
 * What the sound model reads for this description (flag audio.sfx_guard): an example chip → the fixed English
 * description; anything else (English included, so a pasted or «تحسين» text with a brand in it is cleaned too) →
 * Claude Haiku writes an English description of the sound only. Names the user typed and their brand-kit name are
 * removed again in code (scrubSfx), and the text is cut at a sentence to fit ElevenLabs' 450 characters with the
 * no-speech line last. If Claude fails (no key, daily cap, outage) the user's own words go, cleaned the same way,
 * and the speech check after generation is the safety net.
 */
export async function sfxProviderPrompt(userId: string | null, prompt: string, ref: string | null, extraNames: string[] = []): Promise<{ text: string; source: SfxSource }> {
  const idea = sfxIdeaFor(prompt);
  if (idea) return { text: sfxProviderText(SFX_IDEA_EN[idea]), source: 'idea' };
  const kitName = userId ? await getBrandKit(userId).then((k) => k.name ?? '').catch(() => '') : '';
  const names = [...namesIn(prompt), ...extraNames, ...(kitName ? [kitName] : [])];
  try {
    return { text: sfxProviderText(await describeSoundEffect(userId, prompt, ref), names), source: /[a-z]/i.test(prompt) && !/[\u0600-\u06FF]/.test(prompt) ? 'english' : 'ai' };
  } catch (e) {
    console.warn('[sfx] describe failed, sending the words as they are', ref, (e as Error).message?.slice(0, 120));
    return { text: sfxProviderText(prompt, names), source: 'raw' };
  }
}
