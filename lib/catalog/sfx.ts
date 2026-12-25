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

/** ElevenLabs refuses sound text over 450 characters (seen live: 451 → 400 text_too_long). */
export const SFX_PROVIDER_MAX = 450;
/** The «تحسين» button writes at most this much (the no-speech line is added by the server later, never by the enhancer). */
export const SFX_ENHANCE_MAX = 300;

/**
 * Cut to `max` characters without breaking a sentence: the last full sentence that fits, else the last comma or
 * word that fits, closed with a full stop. Never ends mid-word ("no voic").
 */
export function fitSentence(text: string, max: number) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '), cut.endsWith('.') ? cut.length - 1 : -1);
  if (stop >= max * 0.4) return cut.slice(0, stop + 1).trim();
  const comma = cut.lastIndexOf(', ');
  const at = comma >= max * 0.5 ? comma : cut.lastIndexOf(' ');
  return `${cut.slice(0, at > 0 ? at : max).replace(/[\s,;:–—-]+$/, '')}.`;
}

/**
 * Names the user (or their brand kit) gave that must not reach the sound model: anything in quotes, a Latin name
 * inside Arabic text («فلاش لتطبيق Fruit Box»), and words after "called / named / اسمه / براند".
 */
export function namesIn(prompt: string): string[] {
  const out = new Set<string>();
  for (const m of prompt.matchAll(/[«"“'‘]([^»"”'’]{1,60})[»"”'’]/g)) out.add(m[1].trim());
  if (/[\u0600-\u06FF]/.test(prompt)) for (const m of prompt.matchAll(/[A-Za-z][A-Za-z0-9&'’.-]*(?:\s+[A-Za-z0-9&'’.-]+){0,3}/g)) out.add(m[0].trim());
  for (const m of prompt.matchAll(/\b(?:called|named|brand(?:ed)?|app)\s+((?:[A-Z][\w&'’.-]*\s?){1,4})/g)) out.add(m[1].trim());
  for (const m of prompt.matchAll(/(?:اسمه|اسمها|براند|ماركة|علامة|تطبيق|متجر|محل)\s+([^\s،,.]+(?:\s+[^\s،,.]+)?)/g)) out.add(m[1].trim());
  return [...out].filter((n) => n.length >= 2);
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Make a description safe to hear: no quoted text, no given names, no lengths or tempo (the duration slider is the
 * only length), and no no-speech line of its own (the server adds the one line, last). English output only.
 */
export function scrubSfx(text: string, names: string[] = []) {
  let t = ` ${text} `;
  t = t.replace(/[«"“‘][^»"”’]{0,80}[»"”’]/g, ' ');
  for (const n of [...names].sort((a, b) => b.length - a.length)) if (n.trim()) t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${esc(n.trim())}(?![\\p{L}\\p{N}])`, 'giu'), ' ');
  t = t
    .replace(/\b(?:for|of|from)\s+(?:a|an|the)?\s*(?:mobile\s+)?(?:app|brand|company|store|shop)\s+(?:called|named)\s*(?=[,.;]|\s)/gi, ' ')
    .replace(/\b(?:called|named)\s*(?=[,.;])/gi, ' ')
    .replace(/\b(?:sound effect only[,.]?\s*)?no (?:speech|voice|vocals|words)(?:[,\s]+(?:and\s+)?no (?:speech|voice|vocals|words))*\.?/gi, ' ')
    .replace(/\b(?:total\s+)?(?:length|duration)\s+(?:of\s+)?(?:about|around|approximately|roughly)?\s*\d+(?:\.\d+)?\s*(?:-\s*)?(?:s|secs?|seconds?)\b\.?/gi, ' ')
    .replace(/\b(?:about|around|approximately|roughly)?\s*\d+(?:\.\d+)?\s*(?:-\s*)?(?:s|secs?|seconds?)(?:\s+long)?\b/gi, ' ')
    .replace(/\b(?:tempo\s+)?(?:around|about)?\s*\d+\s*bpm(?:\s+feel)?\b/gi, ' ')
    .replace(/(?:,\s*)?\bno\s+(?:s|sp|spe|spee|v|vo|voi|w|wo|wor)\w{0,2}\.?\s*$/i, ' ') // a cut-off «no voic» at the end
    .replace(/\s+([,.;])/g, '$1')
    .replace(/([,;.])(?:\s*[,;.])+/g, (m, a) => (m.includes('.') ? '.' : a))
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[,.;:\s]+/, '')
    .replace(/[\s,;:]+$/, '')
    .replace(/\s+(?:for|of|from|by|with|called|named)$/i, '') // «a chime for» once the name is gone
    .replace(/(^|[.!?]\s+)([a-z])/g, (_, a, b) => a + b.toUpperCase());
  return t;
}

/** The text the sound model reads: the cleaned English description (cut at a sentence), then the no-speech line. Always ≤ 450. */
export function sfxProviderText(english: string, names: string[] = []) {
  const room = SFX_PROVIDER_MAX - SFX_NO_SPEECH.length - 2;
  const d = fitSentence(scrubSfx(english, names), room).replace(/[\s.]+$/, '') || 'Short clean sound effect';
  return `${d}. ${SFX_NO_SPEECH}`;
}

/** A request that is really music (a jingle, a beat, a song) belongs in the music tab. */
export function looksLikeMusic(text: string) {
  return /\b(jingle|music|musical|song|melody|beat|bpm|soundtrack|tune|anthem|chorus|lyrics)\b|موسيق|جنقل|جينقل|أغني|اغني|لحن|نغمة إعلان|إيقاع|ايقاع|شارة/i.test(text);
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
