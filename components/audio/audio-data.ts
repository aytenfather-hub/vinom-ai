import type { L10n } from '@/lib/types';

export const audioTabs = ['tts', 'clone', 'music', 'sfx', 'dub'] as const;
export type AudioTab = (typeof audioTabs)[number];

export type Dialect = 'gulf' | 'levantine' | 'egyptian' | 'msa' | 'maghrebi' | 'us' | 'uk' | 'au' | 'emirati' | 'saudi' | 'kuwaiti' | 'sudanese';
export interface Voice {
  id: string;
  name: L10n;
  lang: 'ar' | 'en';
  dialect: Dialect;
  gender: 'female' | 'male';
  tone: L10n;
  /** preview playback tweak so each card sounds a little different on the single demo clip */
  rate: number;
  seed: string;
  tags?: ('new' | 'popular')[];
  /** VINOM picks: a real sample, a portrait and a style line. Legacy voices have none of these. */
  vinom?: { sample: string; portrait: string; sec: number; style: L10n };
}

const v = (id: string, en: string, ar: string, lang: Voice['lang'], dialect: Dialect, gender: Voice['gender'], toneEn: string, toneAr: string, rate: number, tags?: Voice['tags']): Voice =>
  ({ id, name: { en, ar }, lang, dialect, gender, tone: { en: toneEn, ar: toneAr }, rate, seed: `voice-${id}`, tags });

const vn = (id: string, en: string, ar: string, lang: Voice['lang'], dialect: Dialect, gender: Voice['gender'], styleEn: string, styleAr: string, sec: number): Voice => ({
  id, name: { en, ar }, lang, dialect, gender, tone: { en: styleEn, ar: styleAr }, rate: 1, seed: `voice-${id}`,
  vinom: { sample: `/samples/voices/${id.slice(3)}.v1.mp3`, portrait: `/samples/voices/${id.slice(3)}.v1.webp`, sec, style: { en: styleEn, ar: styleAr } },
});

/**
 * The 20 VINOM voices (owner-approved 2026-12-23): native speakers from the ElevenLabs Voice Library, each with a
 * real 20–30 s sample made on Eleven v3 and an illustrated portrait of an invented person (Nano Banana 3).
 * Server side the ids map to ElevenLabs voices in lib/server/gen/elevenlabs.ts (VOICE_MAP).
 */
export const vinomVoices: Voice[] = [
  vn('vn-hamdan', 'Hamdan', 'حمدان', 'ar', 'emirati', 'male', 'Luxury ads', 'إعلانات فخمة', 25.1),
  vn('vn-reem', 'Reem', 'ريم', 'ar', 'saudi', 'female', 'Warm', 'دافئ', 18.8),
  vn('vn-ziad', 'Ziad', 'زياد', 'ar', 'egyptian', 'male', 'Energetic, youthful', 'حماسي شبابي', 22.9),
  vn('vn-hana', 'Hana', 'هنا', 'ar', 'egyptian', 'female', 'Calm teacher', 'تعليمي هادي', 29.6),
  vn('vn-leen', 'Leen', 'لين', 'ar', 'levantine', 'female', 'Dreamy stories', 'قصص حالمة', 31.2),
  vn('vn-rami', 'Rami', 'رامي', 'ar', 'levantine', 'male', 'Calm, confident', 'هادي وواثق', 24.1),
  vn('vn-tariq', 'Tariq', 'طارق', 'ar', 'msa', 'male', 'Deep documentary', 'وثائقي عميق', 29.1),
  vn('vn-rana', 'Rana', 'رنا', 'ar', 'msa', 'female', 'News anchor', 'مذيعة أخبار', 27.0),
  vn('vn-bader', 'Bader', 'بدر', 'ar', 'kuwaiti', 'male', 'Fast, youthful', 'سريع شبابي', 19.4),
  vn('vn-othman', 'Othman', 'عثمان', 'ar', 'sudanese', 'male', 'Friendly, natural', 'ودود وطبيعي', 20.3),
  vn('vn-marcus', 'Marcus', 'ماركوس', 'en', 'us', 'male', 'Movie trailer', 'إعلان أفلام', 27.3),
  vn('vn-eleanor', 'Eleanor', 'إليانور', 'en', 'uk', 'female', 'Elegant luxury', 'فخامة أنيقة', 24.0),
  vn('vn-chloe', 'Chloe', 'كلوي', 'en', 'us', 'female', 'Friendly tutorial', 'شرح ودود', 24.5),
  vn('vn-kai', 'Kai', 'كاي', 'en', 'au', 'male', 'High energy', 'طاقة عالية', 20.0),
  vn('vn-nathan', 'Nathan', 'ناثان', 'en', 'us', 'male', 'Calm podcast', 'بودكاست هادي', 21.4),
  vn('vn-edward', 'Edward', 'إدوارد', 'en', 'uk', 'male', 'Documentary', 'وثائقي', 23.8),
  vn('vn-claire', 'Claire', 'كلير', 'en', 'us', 'female', 'News anchor', 'مذيعة أخبار', 18.9),
  vn('vn-tyler', 'Tyler', 'تايلر', 'en', 'us', 'male', 'Creator hype', 'صانع محتوى', 25.2),
  vn('vn-isla', 'Isla', 'آيلا', 'en', 'uk', 'female', 'Soft, soothing', 'ناعم ومريح', 31.8),
  vn('vn-graham', 'Graham', 'غراهام', 'en', 'us', 'male', 'Corporate narrator', 'راوي شركات', 29.0),
];

/** Earlier voices: kept (never deleted) and shown only while the voices.vinom switch is off. */
export const legacyVoices: Voice[] = [
  v('noura', 'Noura', 'نورة', 'ar', 'gulf', 'female', 'Warm, friendly', 'دافئ وودود', 1, ['popular']),
  v('saeed', 'Saeed', 'سعيد', 'ar', 'gulf', 'male', 'Deep narrator', 'راوٍ بصوت عميق', 0.9),
  v('layla', 'Layla', 'ليلى', 'ar', 'levantine', 'female', 'Bright, upbeat', 'مشرق ومتفائل', 1.08, ['new']),
  v('karim', 'Karim', 'كريم', 'ar', 'levantine', 'male', 'Casual, conversational', 'عفوي وحواري', 1.02),
  v('mona', 'Mona', 'منى', 'ar', 'egyptian', 'female', 'Lively storyteller', 'حكّاءة حيوية', 1.1),
  v('hassan', 'Hassan', 'حسن', 'ar', 'egyptian', 'male', 'Witty, energetic', 'خفيف الظل ونشيط', 1.05),
  v('faisal', 'Faisal', 'فيصل', 'ar', 'msa', 'male', 'News anchor', 'مذيع أخبار', 0.95, ['popular']),
  v('huda', 'Huda', 'هدى', 'ar', 'msa', 'female', 'Calm documentary', 'هادئة للوثائقيات', 0.92),
  v('yasmine', 'Yasmine', 'ياسمين', 'ar', 'maghrebi', 'female', 'Soft, intimate', 'ناعم وقريب', 1, ['new']),
  v('ava', 'Ava', 'آفا', 'en', 'us', 'female', 'Clear, professional', 'واضح ومحترف', 1),
  v('leo', 'Leo', 'ليو', 'en', 'uk', 'male', 'Polished British', 'بريطاني راقٍ', 0.94),
  v('maya', 'Maya', 'مايا', 'en', 'us', 'female', 'Energetic promo', 'حماسي للإعلانات', 1.12),
  v('theo', 'Theo', 'ثيو', 'en', 'au', 'male', 'Relaxed, warm', 'مسترخٍ ودافئ', 0.98),
];

/** Every voice the studio knows (VINOM picks first). */
export const voices: Voice[] = [...vinomVoices, ...legacyVoices];
/** What the picker shows: the 20 VINOM voices when the switch is on, the earlier list otherwise. */
export const visibleVoices = (vinomOn: boolean): Voice[] => (vinomOn ? vinomVoices : legacyVoices);

/** Speech languages (TTS output, dubbing source/target). Labels in messages: audio.lang.<id> */
export const speechLangs = ['ar-gulf', 'ar-levantine', 'ar-egyptian', 'ar-msa', 'ar-maghrebi', 'ar-sudanese', 'en-us', 'en-gb', 'fr', 'es', 'de', 'tr', 'ur', 'hi', 'id'] as const;
export type SpeechLang = (typeof speechLangs)[number];
export const dialectLang: Record<Dialect, SpeechLang> = { gulf: 'ar-gulf', levantine: 'ar-levantine', egyptian: 'ar-egyptian', msa: 'ar-msa', maghrebi: 'ar-maghrebi', us: 'en-us', uk: 'en-gb', au: 'en-gb', emirati: 'ar-gulf', saudi: 'ar-gulf', kuwaiti: 'ar-gulf', sudanese: 'ar-sudanese' };

export const genres = ['oud', 'maqam', 'khaleeji', 'cinematic', 'lofi', 'pop', 'electronic', 'hiphop', 'ambient', 'acoustic'] as const;
export const moods = ['uplifting', 'calm', 'epic', 'romantic', 'dark', 'playful', 'nostalgic', 'festive'] as const;
export const sfxIdeas = ['souk', 'camel', 'door', 'whoosh', 'rain', 'coffee', 'crowd', 'notification'] as const;
