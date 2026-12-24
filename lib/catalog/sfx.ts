/**
 * Sound effects: what we send to ElevenLabs and how we judge the result (pure, no server code).
 *
 * The sound model reads its text as English. An Arabic description sent as is comes back as a voice reading
 * the words aloud (seen live 2026-12-24 with «تنبيه تطبيق ناعم»). So every description is sent as a
 * professional English description of the sound, plus a fixed line that forbids speech. The ready-made
 * examples use the fixed table below (no AI call, always the same); anything else is translated on the server.
 * After the sound is made, Scribe (speech to text) listens to it: spoken words mean a retry (free to the user),
 * and a second failure refunds with a clear message.
 */

/** The studio's example chips (components/audio/audio-data.ts sfxIdeas) → the English we send. Tested live: no speech in any. */
export const SFX_IDEA_EN = {
  souk: 'Busy traditional Middle Eastern souk market ambience, distant indistinct crowd murmur, footsteps on stone, clinking metal wares, rustling fabric, open-air bazaar atmosphere',
  camel: 'Camel walking slowly on soft desert sand, heavy padded footsteps, soft sand crunch, light desert wind in the background',
  door: 'Old heavy wooden door slowly creaking open, long squeaky rusty hinge, dry wood groan',
  whoosh: 'Fast cinematic whoosh transition, swift air swoosh passing by, clean punchy swish',
  rain: 'Steady rain falling on a corrugated tin roof, dense pattering raindrops, rhythmic metallic tapping',
  coffee: 'Arabic coffee poured from a brass dallah pot into a small porcelain cup, thin stream of hot liquid pouring, gentle splash, soft porcelain clink',
  crowd: 'Huge stadium crowd cheering and roaring after a goal, loud applause, whistles, excited crowd roar',
  notification: 'Soft gentle app notification chime, short bright two-tone ding, clean modern digital interface sound',
} as const;
export type SfxIdea = keyof typeof SFX_IDEA_EN;

/** The chip labels as the studio writes them (messages/{ar,en}/audio.json sfxIdea; a test keeps them in step). */
export const SFX_IDEA_LABELS: Record<SfxIdea, { ar: string; en: string }> = {
  souk: { ar: 'أجواء سوق مزدحم', en: 'Busy souk ambience' },
  camel: { ar: 'خطوات جمل على الرمل', en: 'Camel steps on sand' },
  door: { ar: 'صرير باب خشبي قديم', en: 'Old wooden door creak' },
  whoosh: { ar: 'انتقال سريع «ووش»', en: 'Fast whoosh transition' },
  rain: { ar: 'مطر على سقف معدني', en: 'Rain on a tin roof' },
  coffee: { ar: 'صبّ القهوة العربية', en: 'Arabic coffee being poured' },
  crowd: { ar: 'هتاف جمهور ملعب', en: 'Stadium crowd cheer' },
  notification: { ar: 'تنبيه تطبيق ناعم', en: 'Soft app notification' },
};

/** Always added to what the sound model reads (the owner's wording). */
export const SFX_NO_SPEECH = 'Sound effect only, no speech, no voice, no words.';

/** Compare loosely: case, Arabic diacritics and letter forms, quotes, punctuation and spaces do not matter. */
export function sfxKey(s: string) {
  return s
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[«»"'“”‘’.,،!؟?:;()\-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const BY_LABEL = new Map<string, SfxIdea>(
  (Object.keys(SFX_IDEA_LABELS) as SfxIdea[]).flatMap((k) => [[sfxKey(SFX_IDEA_LABELS[k].ar), k] as const, [sfxKey(SFX_IDEA_LABELS[k].en), k] as const]),
);

/** The example the user picked (Arabic or English chip text, unchanged), or null for their own words. */
export function sfxIdeaFor(prompt: string): SfxIdea | null {
  return BY_LABEL.get(sfxKey(prompt)) ?? null;
}

/** Plain English already (Latin letters, digits, punctuation): no translation needed. */
export function isPlainEnglish(s: string) {
  return /[a-z]/i.test(s) && !/[^\u0000-\u024F\u2000-\u206F]/.test(s);
}

/** The text the sound model reads: the English description, then the no-speech line. */
export function sfxProviderText(english: string) {
  const d = english.trim().replace(/[\s.]+$/, '');
  return `${d}. ${SFX_NO_SPEECH}`.slice(0, 1000);
}

/** One word from Scribe (`type: word | spacing | audio_event`). */
export type ScribeWord = { text?: string; type?: string };

/**
 * Spoken words in a sound effect? Scribe tags noises as audio events ("[door creaking]") and real speech as words.
 * Two or more words with letters is speech (the bug case read three: «تنبيه تطبيق ناعم»); one shout ("goal!") in a
 * crowd is fine.
 */
export function spokenWords(words: ScribeWord[]): string[] {
  return words.filter((w) => w.type === 'word' && /\p{L}/u.test(w.text ?? '')).map((w) => String(w.text).trim());
}
export const hasSpeech = (words: ScribeWord[]) => spokenWords(words).length >= 2;
