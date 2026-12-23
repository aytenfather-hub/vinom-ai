import type { L10n } from '@/lib/types';
import { TRIAL_CREDITS, TRIAL_DAYS } from '@/config/plans';

/** Product changelog (Phase 1: in code; Phase 2: managed from /admin/content). Newest first. */
export type ChangeTag = 'new' | 'improved' | 'fixed';

export interface ChangelogEntry {
  id: string;
  date: string; // ISO day
  version: string;
  title: L10n;
  summary: L10n;
  changes: { tag: ChangeTag; text: L10n }[];
  href?: string;
  seed: string;
}

export const changelog: ChangelogEntry[] = [
  {
    id: 'v2-15', date: '2026-12-23', version: '2.15', seed: 'cl-trial', href: '/pricing',
    title: { en: 'Free trial credits', ar: 'رصيد التجربة المجاني' },
    summary: { en: `New accounts get ${TRIAL_CREDITS} free trial credits once, after confirming their email. They expire after ${TRIAL_DAYS} days and replace the daily free credits.`, ar: `الحساب الجديد يحصل على ${TRIAL_CREDITS} رصيد تجربة مجاني مرة واحدة بعد تأكيد بريده. ينتهي بعد ${TRIAL_DAYS} يوماً، ويحل محل الرصيد اليومي المجاني.` },
    changes: [
      { tag: 'new', text: { en: 'The balance at the top shows how many trial credits are left and when they end.', ar: 'الرصيد في الأعلى يعرض كم باقي من رصيد التجربة ومتى ينتهي.' } },
      { tag: 'new', text: { en: 'A reminder 3 days before the trial ends, in the site and by email.', ar: 'تنبيه قبل انتهاء التجربة بـ 3 أيام، في الموقع وبالإيميل.' } },
      { tag: 'improved', text: { en: 'Trial credits are used first, so credits you buy are kept.', ar: 'رصيد التجربة يُصرف أولاً، فيبقى الرصيد الذي تشتريه محفوظاً.' } },
      { tag: 'improved', text: { en: 'Existing accounts keep their current balance.', ar: 'الحسابات الحالية تحتفظ برصيدها كما هو.' } },
    ],
  },
  {
    id: 'v2-14', date: '2026-12-15', version: '2.14', seed: 'cl-agent', href: '/app/agent',
    title: { en: 'AI Director', ar: 'المخرج الذكي' },
    summary: { en: 'Describe a video idea in a chat and get a full shot list with prompts and a total cost before anything runs.', ar: 'صف فكرة الفيديو في محادثة واحصل على قائمة لقطات كاملة مع الأوصاف والتكلفة الإجمالية قبل تشغيل أي شيء.' },
    changes: [
      { tag: 'new', text: { en: 'Full-screen director chat that asks about audience, length and tone.', ar: 'محادثة إخراج بملء الشاشة تسأل عن الجمهور والمدة والنبرة.' } },
      { tag: 'new', text: { en: '"Run all" queues every shot and shows the combined ✦ cost up front.', ar: '«تشغيل الكل» يضع كل اللقطات في الطابور ويعرض تكلفة ✦ الإجمالية مسبقاً.' } },
      { tag: 'improved', text: { en: 'Shot prompts reuse your trained @characters automatically.', ar: 'أوصاف اللقطات تستخدم شخصياتك المدرّبة @ تلقائياً.' } },
    ],
  },
  {
    id: 'v2-13', date: '2026-12-04', version: '2.13', seed: 'cl-voxa', href: '/app/audio',
    title: { en: 'Gulf Arabic voices', ar: 'أصوات خليجية' },
    summary: { en: 'Voxa now speaks Saudi, Emirati and Kuwaiti Arabic with natural pacing.', ar: 'Voxa يتحدث الآن باللهجات السعودية والإماراتية والكويتية بإيقاع طبيعي.' },
    changes: [
      { tag: 'new', text: { en: 'Nine new Gulf voices for narration and ads.', ar: 'تسعة أصوات خليجية جديدة للتعليق الصوتي والإعلانات.' } },
      { tag: 'improved', text: { en: 'Better handling of mixed Arabic–English scripts and brand names.', ar: 'تعامل أفضل مع النصوص المختلطة عربي–إنجليزي وأسماء العلامات.' } },
      { tag: 'fixed', text: { en: 'Numbers in Arabic scripts are no longer read digit by digit.', ar: 'الأرقام في النصوص العربية لم تعد تُقرأ رقماً رقماً.' } },
    ],
  },
  {
    id: 'v2-12', date: '2026-11-20', version: '2.12', seed: 'cl-motion2', href: '/models/veo-3-1',
    title: { en: 'Veo 3.1 with native sound', ar: 'Veo 3.1 مع صوت مدمج' },
    summary: { en: 'Google’s Veo 3.1 generates the picture and its sound together: dialogue, ambience and effects.', ar: 'Veo 3.1 من Google يولّد الصورة والصوت معاً: حوار وأجواء ومؤثرات.' },
    changes: [
      { tag: 'new', text: { en: 'Sound toggle in the video studio for models that make their own audio.', ar: 'مفتاح الصوت في استوديو الفيديو للموديلات التي تولّد صوتها.' } },
      { tag: 'improved', text: { en: 'Silent runs cost less on Veo 3.1 and Veo 3.1 Fast.', ar: 'التشغيل بدون صوت أرخص على Veo 3.1 و Veo 3.1 Fast.' } },
    ],
  },
  {
    id: 'v2-11', date: '2026-11-06', version: '2.11', seed: 'cl-marketing', href: '/app/marketing',
    title: { en: 'Marketing Studio: URL to Ad', ar: 'استوديو التسويق: من الرابط إلى الإعلان' },
    summary: { en: 'Paste a product page link and get a product card, hooks and ad formats ready to generate.', ar: 'الصق رابط صفحة المنتج واحصل على بطاقة المنتج ونصوص الجذب وصيغ الإعلانات جاهزة للتوليد.' },
    changes: [
      { tag: 'new', text: { en: 'URL to Ad flow with automatic product details.', ar: 'مسار «من الرابط إلى الإعلان» مع تفاصيل المنتج تلقائياً.' } },
      { tag: 'new', text: { en: 'Generate across formats: TikTok, UGC and commercial in one go.', ar: 'التوليد عبر الصيغ: تيك توك ومحتوى المستخدمين والإعلان التجاري دفعة واحدة.' } },
      { tag: 'fixed', text: { en: 'Price text no longer overlaps the product on 9:16 exports.', ar: 'نص السعر لم يعد يغطي المنتج في تصدير 9:16.' } },
    ],
  },
  {
    id: 'v2-10', date: '2026-10-23', version: '2.10', seed: 'cl-presets', href: '/presets',
    title: { en: '354 presets, now searchable', ar: '354 قالباً، والبحث متاح الآن' },
    summary: { en: 'The presets library grew to 354 recipes with categories, search and live previews.', ar: 'مكتبة القوالب كبرت إلى 354 وصفة مع تصنيفات وبحث ومعاينات حيّة.' },
    changes: [
      { tag: 'new', text: { en: 'Lighting and social-trend categories.', ar: 'تصنيفا الإضاءة وترندات السوشيال.' } },
      { tag: 'improved', text: { en: 'Preset previews play on hover and in view on mobile.', ar: 'معاينات القوالب تعمل عند المرور وعند الظهور على الجوال.' } },
    ],
  },
  {
    id: 'v2-9', date: '2026-10-08', version: '2.9', seed: 'cl-refunds',
    title: { en: 'Automatic refunds you can see', ar: 'استرداد تلقائي واضح' },
    summary: { en: 'Failed or cancelled generations now show a "Refunded" line in your credits ledger instantly.', ar: 'التوليدات الفاشلة أو الملغاة تظهر الآن بسطر «مُسترد» في سجل الرصيد فوراً.' },
    changes: [
      { tag: 'improved', text: { en: 'Credits are reserved on submit and captured only on success.', ar: 'الرصيد يُحجز عند الإرسال ولا يُخصم إلا عند النجاح.' } },
      { tag: 'fixed', text: { en: 'Cancelling a queued video could leave credits on hold for a few minutes.', ar: 'إلغاء فيديو في الطابور كان قد يترك الرصيد محجوزاً لبضع دقائق.' } },
    ],
  },
  {
    id: 'v2-8', date: '2026-09-24', version: '2.8', seed: 'cl-characters', href: '/app/characters',
    title: { en: 'Characters with consent checks', ar: 'الشخصيات مع تأكيد الموافقة' },
    summary: { en: 'Train a consistent character from 5–20 photos and call it anywhere with an @handle.', ar: 'درّب شخصية ثابتة من 5 إلى 20 صورة واستدعها في أي مكان باسمها @.' },
    changes: [
      { tag: 'new', text: { en: 'Character training with progress and a page per character.', ar: 'تدريب الشخصيات مع شريط تقدّم وصفحة لكل شخصية.' } },
      { tag: 'new', text: { en: 'Explicit consent step before any training starts.', ar: 'خطوة موافقة صريحة قبل بدء أي تدريب.' } },
    ],
  },
  {
    id: 'v2-7', date: '2026-09-10', version: '2.7', seed: 'cl-edit',
    title: { en: 'Edit tools with before/after', ar: 'أدوات التعديل مع المقارنة قبل وبعد' },
    summary: { en: 'Every edit tool — upscale, relight, reframe and more — now has a draggable before/after slider.', ar: 'كل أداة تعديل — التكبير وإعادة الإضاءة وإعادة التأطير وغيرها — صار فيها شريط مقارنة قبل وبعد.' },
    changes: [
      { tag: 'new', text: { en: 'Video upscale to 4K and stabilise.', ar: 'تكبير الفيديو إلى 4K وتثبيته.' } },
      { tag: 'improved', text: { en: 'Remove background keeps fine hair edges.', ar: 'إزالة الخلفية تحافظ على أطراف الشعر الدقيقة.' } },
      { tag: 'fixed', text: { en: 'Outpaint no longer shifts colours at the seams.', ar: 'التوسيع لم يعد يغيّر الألوان عند الحواف.' } },
    ],
  },
  {
    id: 'v2-6', date: '2026-08-27', version: '2.6', seed: 'cl-rtl',
    title: { en: 'Arabic interface, end to end', ar: 'واجهة عربية كاملة' },
    summary: { en: 'Every screen, email and invoice is now available in Arabic with a true right-to-left layout.', ar: 'كل شاشة وبريد وفاتورة متاحة الآن بالعربية بتخطيط حقيقي من اليمين لليسار.' },
    changes: [
      { tag: 'new', text: { en: 'Language switcher in the header and settings.', ar: 'مبدّل اللغة في الشريط العلوي وفي الإعدادات.' } },
      { tag: 'improved', text: { en: 'Arabic headings use their own display typeface.', ar: 'العناوين العربية تستخدم خطاً عربياً مخصصاً.' } },
      { tag: 'fixed', text: { en: 'Arrows and sliders now point the right way in RTL.', ar: 'الأسهم والمنزلقات تشير الآن بالاتجاه الصحيح في الواجهة العربية.' } },
    ],
  },
  {
    id: 'v2-5', date: '2026-08-12', version: '2.5', seed: 'cl-explore', href: '/explore',
    title: { en: 'Explore and Recreate', ar: 'استكشف وأعد الصنع' },
    summary: { en: 'Browse the community feed and open any piece in the studio with its prompt and settings.', ar: 'تصفّح أعمال المجتمع وافتح أي عمل في الاستوديو بنفس الوصف والإعدادات.' },
    changes: [
      { tag: 'new', text: { en: 'Recreate button on every published creation.', ar: 'زر «أعد الصنع» على كل عمل منشور.' } },
      { tag: 'new', text: { en: 'Likes and public creator profiles.', ar: 'الإعجابات والملفات العامة لصنّاع المحتوى.' } },
    ],
  },
  {
    id: 'v2-4', date: '2026-07-29', version: '2.4', seed: 'cl-speed',
    title: { en: 'Faster queues for paid plans', ar: 'طوابير أسرع للخطط المدفوعة' },
    summary: { en: 'Paid plans run more generations at once, and average video wait time dropped by a third.', ar: 'الخطط المدفوعة تشغّل توليدات أكثر في نفس الوقت، ومتوسط انتظار الفيديو انخفض بمقدار الثلث.' },
    changes: [
      { tag: 'improved', text: { en: 'Concurrent generations: up to 8 on Ultimate.', ar: 'التوليدات المتزامنة: حتى 8 في خطة Ultimate.' } },
      { tag: 'fixed', text: { en: 'Progress bar no longer jumps back after 90%.', ar: 'شريط التقدّم لم يعد يرجع للخلف بعد 90%.' } },
    ],
  },
  {
    id: 'v2-3', date: '2026-07-14', version: '2.3', seed: 'cl-launch',
    title: { en: 'VINOM 2 public launch', ar: 'الإطلاق العام لـ VINOM 2' },
    summary: { en: 'A rebuilt studio for images, video and audio with transparent credit pricing on every button.', ar: 'استوديو أُعيد بناؤه للصور والفيديو والصوت مع تسعير رصيد شفاف على كل زر.' },
    changes: [
      { tag: 'new', text: { en: 'Image, video and audio studios with a shared results panel.', ar: 'استوديوهات الصور والفيديو والصوت مع لوحة نتائج مشتركة.' } },
      { tag: 'new', text: { en: 'Daily free credits on the Free plan.', ar: 'رصيد مجاني يومي في الخطة المجانية.' } },
    ],
  },
];
