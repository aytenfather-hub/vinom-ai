import type { L10n } from '@/lib/types';

export const audioTabs = ['tts', 'clone', 'music', 'sfx', 'dub'] as const;
export type AudioTab = (typeof audioTabs)[number];

export type Dialect = 'gulf' | 'levantine' | 'egyptian' | 'msa' | 'maghrebi' | 'us' | 'uk' | 'au';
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
}

const v = (id: string, en: string, ar: string, lang: Voice['lang'], dialect: Dialect, gender: Voice['gender'], toneEn: string, toneAr: string, rate: number, tags?: Voice['tags']): Voice =>
  ({ id, name: { en, ar }, lang, dialect, gender, tone: { en: toneEn, ar: toneAr }, rate, seed: `voice-${id}`, tags });

/** Voice library (demo). Arabic voices first — Arabic is a first-class language here. */
export const voices: Voice[] = [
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

/** Speech languages (TTS output, dubbing source/target). Labels in messages: audio.lang.<id> */
export const speechLangs = ['ar-gulf', 'ar-levantine', 'ar-egyptian', 'ar-msa', 'ar-maghrebi', 'en-us', 'en-gb', 'fr', 'es', 'de', 'tr', 'ur', 'hi', 'id'] as const;
export type SpeechLang = (typeof speechLangs)[number];
export const dialectLang: Record<Dialect, SpeechLang> = { gulf: 'ar-gulf', levantine: 'ar-levantine', egyptian: 'ar-egyptian', msa: 'ar-msa', maghrebi: 'ar-maghrebi', us: 'en-us', uk: 'en-gb', au: 'en-gb' };

export const genres = ['oud', 'maqam', 'khaleeji', 'cinematic', 'lofi', 'pop', 'electronic', 'hiphop', 'ambient', 'acoustic'] as const;
export const moods = ['uplifting', 'calm', 'epic', 'romantic', 'dark', 'playful', 'nostalgic', 'festive'] as const;
export const sfxIdeas = ['souk', 'camel', 'door', 'whoosh', 'rain', 'coffee', 'crowd', 'notification'] as const;
