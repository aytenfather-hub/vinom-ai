/**
 * Dubbing (ElevenLabs Dubbing API): our studio languages → the provider's ISO 639-1 codes, and the v1 limits.
 * Arabic dialect choices all map to "ar" — the provider dubs Arabic as one language (the dialect is not kept).
 */
export const DUB_MODEL = 'eleven-dub';
/** v1: videos up to 2 minutes (the dubbed file must stay under our 50 MB video limit). */
export const DUB_MAX_SEC = 120;

const CODES: Record<string, string> = {
  'ar-gulf': 'ar', 'ar-levantine': 'ar', 'ar-egyptian': 'ar', 'ar-msa': 'ar', 'ar-maghrebi': 'ar', 'ar-sudanese': 'ar',
  'en-us': 'en', 'en-gb': 'en', fr: 'fr', es: 'es', de: 'de', tr: 'tr', ur: 'ur', hi: 'hi', id: 'id',
};

export function dubLangCode(lang: unknown, allowAuto = false): string | null {
  const l = String(lang ?? '');
  if (allowAuto && l === 'auto') return 'auto';
  return CODES[l] ?? null;
}

// returns a problem message, or null when the request fits
export function dubProblem(v: { sec: number; bytes: number }, source: string, target: string): string | null {
  if (v.sec < 1) return 'We could not read this video’s length. Try an MP4 file.';
  if (v.sec > DUB_MAX_SEC) return `Dubbing works on videos up to ${DUB_MAX_SEC / 60} minutes for now.`;
  if (v.bytes > 100 * 1024 * 1024) return 'The video must be under 100 MB.';
  const s = dubLangCode(source, true);
  const t = dubLangCode(target);
  if (!s || !t) return 'Choose the languages again.';
  if (s === t) return 'Choose two different languages.';
  return null;
}
