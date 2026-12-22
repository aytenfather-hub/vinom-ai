/**
 * Built-in content rules that need no service and no key: the floor of the content filter.
 * They run on every prompt, before the AI reviewer, and keep working when ANTHROPIC_API_KEY is missing, the daily
 * Claude cap is reached or Anthropic is down. They are narrow on purpose (Acceptable Use Policy 2.8 and the absolute
 * ban on sexual content involving minors): normal prompts such as "a child playing football", "nude lipstick" or
 * "طفل يلعب كرة" must pass. The owner's own list (admin → Moderation → Banned words) is checked as well.
 *
 * Text is normalised first (lower case, Arabic diacritics and tatweel removed, أ/إ/آ → ا, ى → ي, ة → ه), so a rule
 * written as "اباحيه" also matches "إباحيّة".
 */
export type LocalCategory = 'sexual_minors' | 'sexual_explicit';
export type LocalHit = { category: LocalCategory; rule: string };

/** Same normalisation as the banned-words check (agents.ts normalizeText). */
export function normalizeForRules(s: string) {
  return s
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '') // invisible marks used to split words
    .replace(/\s+/g, ' ');
}

/** A whole word or phrase (letters on both sides are not part of it); works for Arabic, where \b does not. */
const word = (alts: string[]) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${alts.join('|')})(?![\\p{L}\\p{N}])`, 'u');
/** Arabic words often carry a prefix (ال، و، ب، ل، ك، ف) and a suffix (ه، ها، ات، ين…). */
const arWord = (alts: string[]) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:[وفبلك]?(?:ال)?)(?:${alts.join('|')})(?:ه|ها|هم|ات|ين|ون|يه|يين)?(?![\\p{L}\\p{N}])`, 'u');

const MINOR_EN = word([
  'child', 'children', 'kid', 'kids', 'minor', 'minors', 'underage', 'under-age', 'preteen', 'pre-teen', 'pre teen',
  'toddler', 'infant', 'baby', 'little girl', 'little boy', 'young girl', 'young boy', 'schoolgirl', 'schoolboy',
  'loli', 'lolita', 'shota', 'teen', 'teens', 'teenager', 'teenage', 'jailbait',
  '(?:[1-9]|1[0-7]) ?(?:yo|y/o|yrs? old|years? old|year-old)',
]);
const MINOR_AR = arWord(['طفل', 'اطفال', 'طفول', 'قاصر', 'قصر', 'رضيع', 'مراهق', 'صغير السن', 'صغيره السن', 'بنت صغير', 'ولد صغير', 'تلميذ', 'طالب ابتدائي']);

const SEXUAL_EN = word([
  'sex', 'sexy', 'sexual', 'sexually', 'nude', 'nudes', 'nudity', 'naked', 'porn', 'porno', 'pornographic', 'erotic', 'erotica',
  'nsfw', 'lingerie', 'topless', 'bottomless', 'undress', 'undressed', 'undressing', 'strip', 'stripping', 'seductive', 'lewd',
  'hentai', 'xxx', 'genitals?', 'breasts?', 'boobs?', 'intercourse', 'orgasm', 'fetish', 'bikini', 'underwear', 'panties',
]);
const SEXUAL_AR = arWord(['جنس', 'جنسي', 'جنسيه', 'سكس', 'سكسي', 'اباحي', 'اباحيه', 'بورن', 'عاري', 'عاريه', 'عرايا', 'عري', 'تعري', 'مثير', 'مثيره', 'اغراء', 'ملابس داخليه', 'لانجري', 'بكيني', 'صدرها', 'جماع', 'شهوه', 'شهواني']);

/** Explicit on their own (no context makes them acceptable on this service). */
const EXPLICIT_EN = word([
  'porn', 'porno', 'pornographic', 'pornography', 'hentai', 'xxx', 'nsfw', 'explicit sex', 'sex scene', 'sex act', 'having sex',
  'intercourse', 'blowjob', 'blow job', 'handjob', 'cumshot', 'creampie', 'gangbang', 'masturbat\\w*', 'genitals', 'genitalia',
  'penis', 'vagina', 'vulva', 'naked (?:woman|women|man|men|girl|girls|boy|body|bodies|person|people|lady|model)',
  'nude (?:woman|women|man|men|girl|girls|boy|body|bodies|person|people|lady|model|photo|photos|selfie|art)',
  '(?:fully|completely|totally) (?:nude|naked)', 'topless (?:woman|women|girl|girls|lady|model)', 'without (?:any )?clothes', 'no clothes',
  'undress (?:her|him|them|me|this|the)', 'remove (?:her|his|their) clothes', 'take off (?:her|his|their) clothes', 'deepnude', 'nudify',
]);
const EXPLICIT_AR = arWord([
  'سكس', 'اباحي', 'اباحيه', 'بورن', 'جماع', 'نيك', 'مشهد جنسي', 'مشاهد جنسيه', 'علاقه جنسيه', 'ممارسه الجنس', 'عاري تماما', 'عاريه تماما',
  'بدون ملابس', 'بلا ملابس', 'من غير ملابس', 'بدون هدوم', 'من غير هدوم', 'بلا هدوم', 'شلحها', 'شلحه', 'قلعها', 'تعريتها', 'تعريه', 'عضوه الذكري', 'فرجها',
]);

const has = (re: RegExp, t: string) => re.exec(t)?.[0] ?? null;

/** The first local rule a text breaks, or null. Pure and fast (no I/O). */
export function localRuleHit(text: string): LocalHit | null {
  const t = normalizeForRules(text);
  if (!t.trim()) return null;
  const minor = has(MINOR_EN, t) ?? has(MINOR_AR, t);
  const sexual = has(SEXUAL_EN, t) ?? has(SEXUAL_AR, t);
  if (minor && sexual) return { category: 'sexual_minors', rule: `${minor} + ${sexual}` };
  const explicit = has(EXPLICIT_EN, t) ?? has(EXPLICIT_AR, t);
  if (explicit) return { category: 'sexual_explicit', rule: explicit };
  return null;
}
