import type { VoiceGender } from './voice-pitch';

/**
 * Dubbing keeps the speaker's own voice (the provider clones it). When that is not possible, or the dub comes back
 * with the other gender, the voice is taken from our library instead: same gender as the speaker, closest approximate
 * age, and the target language's dialect. Never a random or default voice. Pure, so it is unit-tested.
 */
export type VoiceAge = 'young' | 'adult' | 'mature';
type LibVoice = { id: string; lang: string; gender: VoiceGender; age: VoiceAge };

/** Our library voices (components/audio/audio-data.ts); age from each voice's character, approximate. */
const LIB: Record<string, LibVoice> = {
  'vn-hamdan': { id: 'vn-hamdan', lang: 'ar-gulf', gender: 'male', age: 'adult' },
  'vn-bader': { id: 'vn-bader', lang: 'ar-gulf', gender: 'male', age: 'young' },
  'vn-reem': { id: 'vn-reem', lang: 'ar-gulf', gender: 'female', age: 'adult' },
  'vn-ziad': { id: 'vn-ziad', lang: 'ar-egyptian', gender: 'male', age: 'young' },
  'vn-hana': { id: 'vn-hana', lang: 'ar-egyptian', gender: 'female', age: 'adult' },
  'vn-rami': { id: 'vn-rami', lang: 'ar-levantine', gender: 'male', age: 'adult' },
  'vn-leen': { id: 'vn-leen', lang: 'ar-levantine', gender: 'female', age: 'young' },
  'vn-tariq': { id: 'vn-tariq', lang: 'ar-msa', gender: 'male', age: 'mature' },
  'vn-rana': { id: 'vn-rana', lang: 'ar-msa', gender: 'female', age: 'adult' },
  'vn-othman': { id: 'vn-othman', lang: 'ar-sudanese', gender: 'male', age: 'adult' },
  'vn-marcus': { id: 'vn-marcus', lang: 'en-us', gender: 'male', age: 'mature' },
  'vn-nathan': { id: 'vn-nathan', lang: 'en-us', gender: 'male', age: 'adult' },
  'vn-tyler': { id: 'vn-tyler', lang: 'en-us', gender: 'male', age: 'young' },
  'vn-graham': { id: 'vn-graham', lang: 'en-us', gender: 'male', age: 'mature' },
  'vn-chloe': { id: 'vn-chloe', lang: 'en-us', gender: 'female', age: 'young' },
  'vn-claire': { id: 'vn-claire', lang: 'en-us', gender: 'female', age: 'adult' },
  'vn-edward': { id: 'vn-edward', lang: 'en-gb', gender: 'male', age: 'mature' },
  'vn-kai': { id: 'vn-kai', lang: 'en-gb', gender: 'male', age: 'young' },
  'vn-eleanor': { id: 'vn-eleanor', lang: 'en-gb', gender: 'female', age: 'adult' },
  'vn-isla': { id: 'vn-isla', lang: 'en-gb', gender: 'female', age: 'young' },
};
export const DUB_LIBRARY_VOICES = Object.keys(LIB);

/** Where to look when the target dialect has no voice of that gender: nearest dialect first. */
const NEAR: Record<string, string[]> = {
  'ar-gulf': ['ar-gulf', 'ar-msa'],
  'ar-egyptian': ['ar-egyptian', 'ar-msa'],
  'ar-levantine': ['ar-levantine', 'ar-msa'],
  'ar-msa': ['ar-msa', 'ar-gulf'],
  'ar-sudanese': ['ar-sudanese', 'ar-msa'],
  'ar-maghrebi': ['ar-msa', 'ar-levantine'],
  'en-us': ['en-us', 'en-gb'],
  'en-gb': ['en-gb', 'en-us'],
};

/** Approximate age from the speaking pitch, within each gender (rough: pitch falls with age). */
export function ageOfPitch(gender: VoiceGender, f0: number | null): VoiceAge {
  if (f0 == null) return 'adult';
  if (gender === 'male') return f0 >= 145 ? 'young' : f0 < 110 ? 'mature' : 'adult';
  return f0 >= 240 ? 'young' : f0 < 195 ? 'mature' : 'adult';
}

const AGE_RANK: Record<VoiceAge, number> = { young: 0, adult: 1, mature: 2 };

/**
 * Our library voice for a dub: same gender, the target's dialect (or its nearest), closest age. Languages we have no
 * voices for (French, Turkish…) take the neutral US/UK English voices of the same gender: the speech-to-speech step
 * keeps the dubbed words and accent and only changes the voice.
 */
export function pickDubVoice(target: string, gender: VoiceGender, f0: number | null): string {
  const age = ageOfPitch(gender, f0);
  const order = NEAR[target] ?? ['en-us', 'en-gb'];
  for (const lang of order) {
    const pool = Object.values(LIB).filter((v) => v.lang === lang && v.gender === gender);
    if (!pool.length) continue;
    pool.sort((a, b) => Math.abs(AGE_RANK[a.age] - AGE_RANK[age]) - Math.abs(AGE_RANK[b.age] - AGE_RANK[age]));
    return pool[0].id;
  }
  // unreachable with the table above (every language list ends in a dialect that has both genders)
  return gender === 'male' ? 'vn-nathan' : 'vn-claire';
}

/** Accent hint for the provider's dub, so "Arabic (Gulf)" is not dubbed as generic Arabic. */
/**
 * ElevenLabs' dialect hint (target_accent, experimental, values unpublished). These lowercase values were checked
 * against the live API on 2026-12-24: each passed its dialect check; "Gulf Arabic (Khaleeji)", "msa", "sudanese",
 * "maghrebi", "us" and "uk" were refused. No hint for MSA and Sudanese (the default Arabic); Maghrebi uses "moroccan".
 */
const ACCENTS: Record<string, string> = {
  'ar-gulf': 'gulf',
  'ar-egyptian': 'egyptian',
  'ar-levantine': 'levantine',
  'ar-maghrebi': 'moroccan',
  'en-us': 'american',
  'en-gb': 'british',
};
export const dubAccent = (target: string): string | null => ACCENTS[target] ?? null;

/** Below this length a clip may not carry enough of the speaker's voice to clone it well: the studio says so first. */
export const DUB_SHORT_SEC = 10;
export const dubIsShort = (sec: number): boolean => sec > 0 && sec < DUB_SHORT_SEC;
