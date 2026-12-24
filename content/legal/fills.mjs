import fs from 'node:fs';

/**
 * Every value put into the official legal texts, in one place. The .md files under en/ and ar/ stay exactly as
 * supplied (English = governing text, Arabic = its translation); scripts/build-legal.mjs applies these fills and
 * writes lib/content/legal-texts.generated.ts. A [[...]] left after the fills is shown on the page as
 * "awaiting confirmation" and is listed in PENDING below — nothing is invented to make it disappear.
 */

/**
 * [[LAST_UPDATED]]: the day the texts go live. It is also the version id of the whole legal pack (terms_version on
 * every signup and order). Any change to a published text needs a new date here: the build stores a snapshot per
 * version in content/legal/versions/ and keeps the older ones untouched (see scripts/build-legal.mjs).
 */
export const LEGAL_UPDATED = '2026-12-24.2';

/**
 * Every published version in the order it went live, with the day it went live (UK). The version id is
 * YYYY-MM-DD, or YYYY-MM-DD.N for the Nth version published on the same day. The date shown on the pages
 * ("Last updated", version list) is the day in this list, never a future day.
 * '2026-12-24' went live on 23 December 2026: its stored text says "24 December 2026" and stays frozen as published
 * (orders that agreed to it keep it), but the site shows its real publication day.
 */
export const LEGAL_PUBLISHED = [
  ['2026-12-20', '2026-12-20'],
  ['2026-12-23', '2026-12-23'],
  ['2026-12-24', '2026-12-23'],
  ['2026-12-23.3', '2026-12-23'],
  // free trial: 50 Credits once, expire after 30 days (clause 5.4)
  ['2026-12-23.4', '2026-12-23'],
  // plan changes only at the end of a period (6.7); unused subscription Credits carry over (5.4)
  ['2026-12-24.2', '2026-12-24'],
];
export const publishedOn = (v) => (LEGAL_PUBLISHED.find(([id]) => id === v) ?? [v, v.slice(0, 10)])[1];

/**
 * Registered office: one value for the whole site (config/registered-office.json). Empty until the owner gives the
 * new address; while empty every sentence that names it is left out of the texts (no blank, no placeholder).
 */
const RO = JSON.parse(fs.readFileSync(new URL('../../config/registered-office.json', import.meta.url), 'utf8'));
/** One line, English (the legal texts in both languages give it in Latin letters, as registered). */
export const REGISTERED_OFFICE = RO.street.trim() ? [RO.street, RO.area, RO.city, RO.postcode, RO.country.en].map((x) => x.trim()).filter(Boolean).join(', ') : '';
/** In Arabic text the Latin address is wrapped in Unicode isolates (LRI … PDI, invisible) so it stays left-to-right: "71-75", never "75-71". */
const officeFor = (L) => (L === 'ar' ? `\u2066${REGISTERED_OFFICE}\u2069` : REGISTERED_OFFICE);

/** The only working mailbox on vinomai.com (support@ bounces). One mailbox for every role, as the owner allowed. */
const MAIL = 'info@vinomai.com';

/** ICO line: hidden until the owner confirms the registration is active (config/company.ts holds the same flag). */
export const ICO_SHOW = false;

const fmt = (iso, locale) =>
  new Intl.DateTimeFormat(locale === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

const COOKIE_TABLE = {
  en: `| Name | Provider | Category | Purpose | Duration |
|---|---|---|---|---|
| \`sb-jbtlawklmzmdbatrnxlw-auth-token\` (may be split into \`.0\`, \`.1\`) | VINOM (Supabase Auth) | Strictly necessary | keeps you signed in securely; set only after you sign in | up to 400 days, renewed while you use VINOM; deleted when you sign out |
| \`sb-jbtlawklmzmdbatrnxlw-auth-token-code-verifier\` | VINOM (Supabase Auth) | Strictly necessary | secures "Sign in with Google" and sign-in links while you sign in | until sign-in completes |
| \`vinom_did\` | VINOM | Strictly necessary | a random code for this browser, used only to prevent sign-up abuse; not linked to your Account | 400 days |
| \`vinom_session\` | VINOM | Strictly necessary | used only when VINOM staff open a support session; not set for customers | 30 days |
| \`vinom_consent\` | VINOM | Strictly necessary | stores your cookie choices | 6 months |
| \`VINOM_LOCALE\` | VINOM | Preferences | remembers your language | 1 year |
| \`vinom_theme\` | VINOM | Preferences | remembers light, dark or system theme (only if you change it) | 1 year |
| \`vinom_rm\` | VINOM | Preferences | remembers your reduced-motion setting (only if you change it) | 1 year |
| \`vinom.auth-epoch\` (local storage) | VINOM | Strictly necessary | signs you out in every open tab when you sign out | until you clear it |
| \`vinom.canvas.v1.current\`, \`vinom.canvas.v1.saved\` (local storage) | VINOM | Strictly necessary | keeps your Canvas drafts on this device, only if you use Canvas | until you delete them |
| \`vinom_help_vote:*\` (local storage) | VINOM | Preferences | remembers your "Was this helpful?" answer in the Help Center | until you clear it |
| \`vinom-media-v1\`, \`vinom-private-v1\` (browser cache) | VINOM | Strictly necessary | stores pages, images and videos so VINOM loads quickly and Back is instant; your private copies are deleted when you sign out | until replaced or cleared |
| Stripe Checkout cookies | Stripe | Strictly necessary | set by Stripe on its own checkout page, for payment and fraud prevention, only when you pay | set by Stripe |
| Google sign-in cookies | Google | Strictly necessary | only if you choose "Sign in with Google", on Google's pages | set by Google |`,
  ar: `| الاسم | المزوّد | الفئة | الغرض | المدة |
|---|---|---|---|---|
| \`sb-jbtlawklmzmdbatrnxlw-auth-token\` (قد يُقسَّم إلى \`.0\` و\`.1\`) | VINOM (Supabase Auth) | ضرورية للغاية | يُبقي تسجيل دخولك آمناً؛ ولا يُوضع إلا بعد تسجيل دخولك | حتى 400 يوم، ويُجدَّد ما دمت تستخدم ڤينوم؛ ويُحذف عند تسجيل خروجك |
| \`sb-jbtlawklmzmdbatrnxlw-auth-token-code-verifier\` | VINOM (Supabase Auth) | ضرورية للغاية | يؤمّن «تسجيل الدخول عبر Google» وروابط الدخول أثناء تسجيل دخولك | حتى اكتمال تسجيل الدخول |
| \`vinom_did\` | VINOM | ضرورية للغاية | رمز عشوائي لهذا المتصفح يُستخدم فقط لمنع إساءة استخدام التسجيل؛ ولا يرتبط بحسابك | 400 يوم |
| \`vinom_session\` | VINOM | ضرورية للغاية | يُستخدم فقط عندما يفتح فريق ڤينوم جلسة دعم؛ ولا يُوضع للعملاء | 30 يوماً |
| \`vinom_consent\` | VINOM | ضرورية للغاية | يخزّن اختياراتك المتعلقة بملفات تعريف الارتباط | 6 أشهر |
| \`VINOM_LOCALE\` | VINOM | التفضيلات | يتذكّر لغتك | سنة واحدة |
| \`vinom_theme\` | VINOM | التفضيلات | يتذكّر المظهر الفاتح أو الداكن أو مظهر النظام (فقط إذا غيّرته) | سنة واحدة |
| \`vinom_rm\` | VINOM | التفضيلات | يتذكّر إعداد تقليل الحركة (فقط إذا غيّرته) | سنة واحدة |
| \`vinom.auth-epoch\` (التخزين المحلي) | VINOM | ضرورية للغاية | يسجّل خروجك من كل علامات التبويب المفتوحة عند تسجيل خروجك | حتى تحذفه |
| \`vinom.canvas.v1.current\` و\`vinom.canvas.v1.saved\` (التخزين المحلي) | VINOM | ضرورية للغاية | يحفظ مسودات اللوحة (Canvas) على هذا الجهاز، فقط إذا استخدمت اللوحة | حتى تحذفها |
| \`vinom_help_vote:*\` (التخزين المحلي) | VINOM | التفضيلات | يتذكّر إجابتك على «هل أفادك هذا؟» في مركز المساعدة | حتى تحذفه |
| \`vinom-media-v1\` و\`vinom-private-v1\` (ذاكرة المتصفح المؤقتة) | VINOM | ضرورية للغاية | تحفظ الصفحات والصور والفيديوهات ليفتح ڤينوم بسرعة ويعمل زر الرجوع فوراً؛ وتُحذف نسخك الخاصة عند تسجيل خروجك | حتى تُستبدل أو تُحذف |
| ملفات تعريف الارتباط الخاصة بـ Stripe Checkout | Stripe | ضرورية للغاية | تضعها Stripe على صفحة الدفع الخاصة بها، للدفع ومنع الاحتيال، فقط عند الدفع | تحددها Stripe |
| ملفات تعريف الارتباط الخاصة بتسجيل الدخول عبر Google | Google | ضرورية للغاية | فقط إذا اخترت «تسجيل الدخول عبر Google»، على صفحات Google | تحددها Google |`,
};

const PROVIDERS = {
  en: '(Replicate and the model developers it serves; fal.ai; ElevenLabs for voice and audio; Anthropic for the prompt assistant and writing helpers)',
  ar: '(Replicate ومطوّرو النماذج التي يقدّمها؛ وfal.ai؛ وElevenLabs للصوت والتعليق الصوتي؛ وAnthropic لمساعد كتابة الأوامر وأدوات الكتابة)',
};

const ICO_SENTENCE = {
  en: "We are registered with the UK Information Commissioner's Office (ICO) under registration number ZC004857.",
  ar: 'نحن مسجّلون لدى مكتب مفوّض المعلومات في المملكة المتحدة (ICO) برقم التسجيل ZC004857.',
};

/** Ordered replacements: [pattern, value per locale]. Each pattern must match at least once (the build checks). */
export function fills(locale) {
  const L = locale === 'ar' ? 'ar' : 'en';
  return [
    [/\[\[LAST_UPDATED\]\]/g, fmt(publishedOn(LEGAL_UPDATED), L)],
    [/\[\[(SUPPORT|PRIVACY|ABUSE|LEGAL)_EMAIL\]\]/g, MAIL],
    // Product: free plan = watermark + no commercial use (config/plans.ts); the clause already limits commercial use to paid plans.
    [/ \[\[CONFIRM: free plan commercial use \/ watermark\]\]/g, ''],
    // Owner: pornographic content is not allowed.
    // Providers actually used (database, 60 days: Replicate 258, fal 15, ElevenLabs 9; Anthropic runs the text helpers).
    [/\([^()]*Replicate[^()]*\) \[\[CONFIRM list\]\]/g, PROVIDERS[L]],
    // Email is sent through Resend (lib/server/email/resend.ts).
    [/\(Resend\) \[\[CONFIRM\]\]/g, '(Resend)'],
    // The banner asks before anything optional, for every visitor; preferences are covered by the UK exemption.
    [/ \[\[If visitors in the EU: ask consent for anything beyond strictly necessary\]\]/g, ''],
    // Audit: no analytics tool on the site.
    [/\[\[CONFIRM: which tool, or "We do not currently use analytics cookies\."\]\]/g, L === 'ar' ? 'ولا نستخدم حالياً أي ملفات تعريف ارتباط للإحصاءات.' : 'We do not currently use analytics cookies.'],
    // Cookie table: replaced by the audited list (live site, 2026-12-20, plus keys set only by specific actions).
    [/\| (Name|الاسم) \|[\s\S]*?\n\n\[\[SESSION MUST AUDIT:[^\]]*\]\]/g, COOKIE_TABLE[L]],
    [/\[\[ICO_LINE[^\]]*\]\]\n\n/g, ICO_SHOW ? `${ICO_SENTENCE[L]}\n\n` : ''],
    // Registered office (config/registered-office.json): left out while empty.
    [/\[\[REGISTERED_OFFICE_CLAUSE\]\]/g, REGISTERED_OFFICE ? (L === 'ar' ? `، ويقع مكتبها المسجّل في **${officeFor(L)}**` : `, whose registered office is at **${REGISTERED_OFFICE}**`) : ''],
    [/\[\[REGISTERED_OFFICE_ITEM\]\]\n/g, REGISTERED_OFFICE ? `- ${L === 'ar' ? 'المكتب المسجّل' : 'Registered office'}: ${officeFor(L)}\n` : ''],
    [/\[\[REGISTERED_OFFICE_FOOTER\]\]/g, REGISTERED_OFFICE ? ` · ${L === 'ar' ? 'المكتب المسجّل' : 'Registered office'}: ${officeFor(L)}` : ''],
  ];
}

/** Still waiting for the owner. Shown on the page as "awaiting confirmation"; launch is blocked until empty. */
export const PENDING = [];
