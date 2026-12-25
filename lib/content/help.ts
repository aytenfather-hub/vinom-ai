import type { L10n } from '@/lib/types';
import { plans, TRIAL_CREDITS, TRIAL_DAYS } from '@/config/plans';
import { quote } from '@/config/pricing';
import { DISPLAY_CTX } from '@/lib/catalog/tool-prices';

// Every credit and plan number below comes from config/plans and quote(): none is typed into the text.
const plan = (id: string) => plans.find((x) => x.id === id)!;
const n = (x: number) => x.toLocaleString('en-US');
const TRIAL = n(TRIAL_CREDITS);
const TRIAL_D = n(TRIAL_DAYS);
const MONTHLY = (id: string) => n(plan(id).monthlyCredits);
/** the image studio's own first run: FLUX Schnell, one image at 1K */
const IMAGE_EXAMPLE = quote('image.create', { model: 'flux-schnell', resolution: '1K', numImages: 1 }, DISPLAY_CTX).total;
const YEARLY_SAVING = Math.round(Math.min(...plans.filter((x) => x.priceMonthly > 0).map((x) => (1 - x.priceYearly / x.priceMonthly) * 100)));

/** Help center content (bilingual). UI chrome strings live in messages/{locale}/help.json. */

export const helpCategories = ['getting-started', 'credits', 'billing', 'studios', 'safety', 'account'] as const;
export type HelpCategory = (typeof helpCategories)[number];

export type HelpBlock =
  | { type: 'h'; text: L10n }
  | { type: 'p'; text: L10n }
  | { type: 'ul'; items: L10n[] }
  | { type: 'steps'; items: L10n[] }
  | { type: 'note'; text: L10n };

export interface HelpArticle {
  slug: string;
  category: HelpCategory;
  title: L10n;
  excerpt: L10n;
  updated: string; // ISO date
  minutes: number;
  popular?: boolean;
  body: HelpBlock[];
  related: string[];
}

const p = (en: string, ar: string): HelpBlock => ({ type: 'p', text: { en, ar } });
const h = (en: string, ar: string): HelpBlock => ({ type: 'h', text: { en, ar } });
const note = (en: string, ar: string): HelpBlock => ({ type: 'note', text: { en, ar } });
const ul = (...items: [string, string][]): HelpBlock => ({ type: 'ul', items: items.map(([en, ar]) => ({ en, ar })) });
const steps = (...items: [string, string][]): HelpBlock => ({ type: 'steps', items: items.map(([en, ar]) => ({ en, ar })) });

export const helpArticles: HelpArticle[] = [
  {
    slug: 'create-your-first-image',
    category: 'getting-started',
    title: { en: 'Create your first image in under a minute', ar: 'اصنع أول صورة لك في أقل من دقيقة' },
    excerpt: { en: 'Open the Image studio, describe what you want, check the cost and press Generate.', ar: 'افتح استوديو الصور، صف ما تريد، راجع التكلفة واضغط «توليد».' },
    updated: '2026-11-20', minutes: 2, popular: true,
    body: [
      p('Every creation on VINOM starts with a short description, called a prompt. You don\'t need special wording — write it the way you\'d explain it to a designer.',
        'كل عمل على ڤينوم يبدأ بوصف قصير نسمّيه «البرومبت». ما تحتاج صياغة خاصة — اكتبه كأنك تشرح الفكرة لمصمم.'),
      steps(
        ['Go to Image from the top bar (or press ⌘K and type “image”).', 'ادخل «صورة» من الشريط العلوي (أو اضغط ⌘K واكتب «صورة»).'],
        ['Describe the picture: subject, place, light and mood. Example: “a coffee cup on a sunny balcony in Jeddah, warm morning light”.', 'صف الصورة: العنصر، المكان، الإضاءة والجو. مثال: «فنجان قهوة على بلكونة مشمسة في جدة، ضوء صباحي دافئ».'],
        ['Pick an aspect ratio — 1:1 for posts, 9:16 for stories and Reels, 16:9 for YouTube.', 'اختر الأبعاد — 1:1 للمنشورات، 9:16 للستوري والريلز، 16:9 ليوتيوب.'],
        [`Check the price on the button (for example “Generate ✦ ${IMAGE_EXAMPLE}”) and press it.`, `راجع السعر على الزر (مثلاً «توليد ✦ ${IMAGE_EXAMPLE}») واضغطه.`],
        ['Your result appears on the right. Hover it to download, favourite, upscale or animate it into a video.', 'تظهر النتيجة على اليمين. مرّر عليها لتنزيلها أو تفضيلها أو رفع دقتها أو تحويلها إلى فيديو.'],
      ),
      note('Not happy with it? Press Rerun to try again with the same settings, or tap Enhance to let VINOM rewrite your prompt with more detail.',
        'ما عجبتك؟ اضغط «إعادة» لتجربة جديدة بنفس الإعدادات، أو «تحسين» ليعيد ڤينوم صياغة وصفك بتفاصيل أكثر.'),
    ],
    related: ['writing-prompts-in-arabic', 'what-are-credits', 'tour-of-the-studios'],
  },
  {
    slug: 'tour-of-the-studios',
    category: 'getting-started',
    title: { en: 'A quick tour of the studios', ar: 'جولة سريعة في الاستوديوهات' },
    excerpt: { en: 'Image, Video, Audio, Edit, Marketing and Film — what each studio is for.', ar: 'الصور والفيديو والصوت والتعديل والتسويق والأفلام — ما فائدة كل استوديو.' },
    updated: '2026-11-18', minutes: 3,
    body: [
      p('All studios share the same layout: settings on one side, results on the other. On a phone, settings open in a sheet from the bottom.',
        'كل الاستوديوهات لها نفس التصميم: الإعدادات في جهة، والنتائج في الجهة الأخرى. على الجوال، تفتح الإعدادات في لوحة من الأسفل.'),
      ul(
        ['Image — text to image with up to 4 reference pictures, styles and 1K–4K output.', 'الصور — من نص إلى صورة مع حتى 4 صور مرجعية، وأنماط، ودقة من 1K إلى 4K.'],
        ['Video — create clips from 3 to 15 seconds, set start and end frames, or edit an existing clip.', 'الفيديو — اصنع مقاطع من 3 إلى 15 ثانية، وحدّد إطار البداية والنهاية، أو عدّل مقطعاً موجوداً.'],
        ['Audio — text to speech with Arabic voices, music, sound effects and dubbing.', 'الصوت — تحويل النص إلى كلام بأصوات عربية، وموسيقى، ومؤثرات صوتية، ودبلجة.'],
        ['Edit — upscale, remove backgrounds, relight, reframe to 9:16 and more, with a before/after slider.', 'التعديل — رفع الدقة، وإزالة الخلفية، وإعادة الإضاءة، وتحويل الأبعاد إلى 9:16 وغيرها، مع مقارنة قبل وبعد.'],
        ['Marketing Studio — turn a product photo or a link into ready-to-post ads.', 'استوديو التسويق — حوّل صورة منتج أو رابطاً إلى إعلانات جاهزة للنشر.'],
        ['Film Studio — plan scenes and shots, keep characters consistent, export one film.', 'استوديو الأفلام — خطّط المشاهد واللقطات، وحافظ على ثبات الشخصيات، وصدّر فيلماً واحداً.'],
      ),
      p('Every button that costs credits shows its price before you press it, so there are no surprises.',
        'كل زر يكلّف رصيداً يعرض سعره قبل الضغط، فلا توجد مفاجآت.'),
    ],
    related: ['create-your-first-image', 'video-studio-basics', 'how-credits-are-charged'],
  },
  {
    slug: 'what-are-credits',
    category: 'credits',
    title: { en: 'What are credits (✦) and how do I get them?', ar: 'ما هو الرصيد (✦) وكيف أحصل عليه؟' },
    excerpt: { en: 'Credits are VINOM\'s single currency for every generation. Here\'s where they come from.', ar: 'الرصيد هو العملة الموحّدة لكل عملية توليد في ڤينوم. إليك من أين يأتي.' },
    updated: '2026-12-02', minutes: 3, popular: true,
    body: [
      p('Credits, shown with the ✦ spark, pay for everything you generate: images, video seconds, audio and edits. One balance works across every studio.',
        'الرصيد، ويظهر برمز الشرارة ✦، هو ما تدفع به مقابل كل ما تولّده: الصور، وثواني الفيديو، والصوت، والتعديلات. رصيد واحد يعمل في كل الاستوديوهات.'),
      h('Ways to get credits', 'طرق الحصول على الرصيد'),
      ul(
        [`Free plan: ${TRIAL} free trial credits, once per person, added after you confirm your email. They expire ${TRIAL_D} days after you receive them and don’t renew. They are used before any credits you buy, and credits you buy never expire with them.`, `الباقة المجانية: ${TRIAL} رصيد تجربة مجاني، مرة واحدة لكل شخص، يُضاف بعد تأكيد بريدك. ينتهي بعد ${TRIAL_D} يوماً من استلامه ولا يتجدد. يُصرف قبل أي رصيد تشتريه، والرصيد المشترى لا ينتهي معه.`],
        [`Paid plans: a monthly allowance — ${MONTHLY('basic')} on Basic, ${MONTHLY('pro')} on Pro, ${MONTHLY('ultimate')} on Ultimate and ${MONTHLY('business')} on Business.`, `الباقات المدفوعة: رصيد شهري — ${MONTHLY('basic')} في الأساسية، و${MONTHLY('pro')} في الاحترافية، و${MONTHLY('ultimate')} في المتكاملة، و${MONTHLY('business')} في باقة الأعمال.`],
        ['Top-up packs: buy extra credits any time, without changing your plan.', 'باقات الشحن: اشترِ رصيداً إضافياً في أي وقت دون تغيير باقتك.'],
        ['Bonuses: the welcome gift and referral rewards.', 'المكافآت: هدية الترحيب ومكافآت دعوة الأصدقاء.'],
      ),
      h('Where to see your balance', 'أين أرى رصيدي'),
      p('Your balance is always in the top bar. For a full history of what you spent and received, open Settings → Credits & usage.',
        'رصيدك ظاهر دائماً في الشريط العلوي. ولسجل كامل بما صرفته واستلمته، افتح الإعدادات ← الرصيد والاستهلاك.'),
    ],
    related: ['how-credits-are-charged', 'top-up-packs', 'choosing-a-plan'],
  },
  {
    slug: 'how-credits-are-charged',
    category: 'credits',
    title: { en: 'How a generation is charged: reserve, capture, refund', ar: 'كيف تُحسب تكلفة التوليد: حجز ثم خصم أو استرداد' },
    excerpt: { en: 'We hold the credits when you press Generate and only keep them if the result succeeds.', ar: 'نحجز الرصيد عند الضغط على «توليد»، ولا نخصمه إلا إذا نجحت النتيجة.' },
    updated: '2026-12-02', minutes: 3, popular: true,
    body: [
      p('The cost is calculated on our servers from the model, duration, resolution and number of results. The button shows it live as you change settings.',
        'تُحسب التكلفة على خوادمنا حسب النموذج والمدة والدقة وعدد النتائج. ويعرضها الزر مباشرة وأنت تغيّر الإعدادات.'),
      steps(
        ['Reserve — when you press Generate, the price is set aside from your balance.', 'الحجز — عند الضغط على «توليد» يُجنَّب السعر من رصيدك.'],
        ['Capture — if the result is delivered, the reserved credits are spent.', 'الخصم — إذا وصلت النتيجة، يُخصم الرصيد المحجوز.'],
        ['Refund — if the generation fails or is cancelled, the full amount returns automatically. You\'ll see “Refunded ✦ X” in your history.', 'الاسترداد — إذا فشل التوليد أو أُلغي، يعود المبلغ كاملاً تلقائياً. وسترى «تم رد ✦ X» في سجلك.'],
      ),
      note('Not enough credits? The button changes to “Get credits” and opens the top-up window instead of starting the job.',
        'رصيدك لا يكفي؟ يتحوّل الزر إلى «احصل على رصيد» ويفتح نافذة الشحن بدلاً من بدء التوليد.'),
    ],
    related: ['refunds-for-failed-generations', 'what-are-credits', 'top-up-packs'],
  },
  {
    slug: 'refunds-for-failed-generations',
    category: 'billing',
    title: { en: 'Refunds for failed generations', ar: 'استرداد الرصيد عند فشل التوليد' },
    excerpt: { en: 'Failed jobs are refunded automatically. Here\'s what counts as a failure and how to ask for a review.', ar: 'العمليات الفاشلة تُسترد تلقائياً. إليك ما يُعتبر فشلاً وكيف تطلب مراجعة.' },
    updated: '2026-12-05', minutes: 3, popular: true,
    body: [
      p('If a generation errors out, times out or is blocked by our safety checks before producing a result, the credits come back to your balance automatically — no ticket needed.',
        'إذا تعطّل التوليد أو تجاوز الوقت المسموح أو أوقفته فحوصات الأمان قبل أن يُنتج نتيجة، يعود الرصيد إلى حسابك تلقائياً — دون حاجة لفتح تذكرة.'),
      h('What isn\'t refunded automatically', 'ما لا يُسترد تلقائياً'),
      ul(
        ['Results that were delivered but you didn\'t like. AI output varies; try Rerun or adjust your prompt.', 'النتائج التي وصلت ولم تعجبك. نتائج الذكاء الاصطناعي تتفاوت؛ جرّب «إعادة» أو عدّل وصفك.'],
        ['Generations you deleted after they finished.', 'التوليدات التي حذفتها بعد اكتمالها.'],
      ),
      h('Asking for a review', 'طلب مراجعة'),
      p('If a result is clearly broken — a black video, a corrupted file, audio with no sound — contact us from the Help center within 14 days with the generation link. We review every request and return credits when the problem is on our side.',
        'إذا كانت النتيجة معطوبة بوضوح — فيديو أسود، أو ملف تالف، أو صوت بلا صوت — تواصل معنا من مركز المساعدة خلال 14 يوماً مع رابط التوليد. نراجع كل طلب ونعيد الرصيد إذا كان الخلل من جهتنا.'),
      note('Refunds of money for subscriptions and top-ups follow our Refund Policy.', 'استرداد المبالغ المالية للاشتراكات وباقات الشحن يخضع لسياسة الاسترداد.'),
    ],
    related: ['how-credits-are-charged', 'change-or-cancel-plan', 'top-up-packs'],
  },
  {
    slug: 'choosing-a-plan',
    category: 'billing',
    title: { en: 'Which plan is right for me?', ar: 'أي باقة تناسبني؟' },
    excerpt: { en: 'Compare Free, Basic, Pro, Ultimate and Business by credits, speed and resolution.', ar: 'قارن بين المجانية والأساسية والاحترافية والمتكاملة والأعمال من حيث الرصيد والسرعة والدقة.' },
    updated: '2026-12-24', minutes: 3,
    body: [
      ul(
        [`Free — ${TRIAL} free trial credits once (expire after ${TRIAL_D} days), up to ${plan('free').maxResolution}, watermark, personal use only.`, `المجانية — ${TRIAL} رصيد تجربة مجاني مرة واحدة (ينتهي بعد ${TRIAL_D} يوماً)، حتى ${plan('free').maxResolution}، مع علامة مائية، للاستخدام الشخصي فقط.`],
        [`Basic — ${MONTHLY('basic')} credits a month, ${plan('basic').maxResolution}, no watermark, commercial use.`, `الأساسية — ${MONTHLY('basic')} نقطة شهرياً، دقة ${plan('basic').maxResolution}، بلا علامة مائية، مع الاستخدام التجاري.`],
        [`Pro — ${MONTHLY('pro')} credits, ${plan('pro').concurrency} jobs at once and faster queues. Our most popular plan.`, `الاحترافية — ${MONTHLY('pro')} نقطة، و${plan('pro').concurrency} عمليات في نفس الوقت، وطابور أسرع. الباقة الأكثر طلباً.`],
        [`Ultimate — ${MONTHLY('ultimate')} credits, ${plan('ultimate').maxResolution} output and ${plan('ultimate').concurrency} jobs at once.`, `المتكاملة — ${MONTHLY('ultimate')} نقطة، ودقة ${plan('ultimate').maxResolution}، و${plan('ultimate').concurrency} عمليات في نفس الوقت.`],
        // team seats and shared credits are not built yet: the pricing page shows them as «coming soon» (ready.team_seats)
        [`Business — ${MONTHLY('business')} credits a month, ${plan('business').maxResolution} output and ${plan('business').concurrency} jobs at once. Team seats are coming soon.`, `الأعمال — ${MONTHLY('business')} نقطة شهرياً، ودقة ${plan('business').maxResolution}، و${plan('business').concurrency} عملية في نفس الوقت. مقاعد الفريق قريباً.`],
      ),
      p(`Paying yearly saves about ${YEARLY_SAVING}%. To change plan later, cancel the current one from Settings → Billing and choose the new one when its period ends.`,
        `الدفع السنوي يوفّر قرابة ${YEARLY_SAVING}%. ولو حبيت تغيّر باقتك لاحقاً، ألغِ الحالية من الإعدادات ← الفوترة، واختر الجديدة بعد نهاية فترتها.`),
    ],
    related: ['change-or-cancel-plan', 'what-are-credits', 'top-up-packs'],
  },
  {
    slug: 'change-or-cancel-plan',
    category: 'billing',
    title: { en: 'Change or cancel your plan', ar: 'تغيير الباقة أو إلغاؤها' },
    excerpt: { en: 'Cancel any time; your plan stays until the period ends, and then you can choose another one.', ar: 'ألغِ في أي وقت؛ باقتك تبقى حتى نهاية الفترة، وبعدها تقدر تختار باقة تانية.' },
    updated: '2026-12-24', minutes: 2,
    body: [
      steps(
        ['Open Settings → Billing.', 'افتح الإعدادات ← الفوترة.'],
        ['To stop renewing, choose Cancel plan. You keep your plan and its credits until the period ends.', 'لإيقاف التجديد، اختر «إلغاء الباقة». تبقى باقتك ورصيدها فعّالة حتى نهاية الفترة.'],
        ['When the period ends, open Pricing and choose the new plan.', 'لما تنتهي الفترة، افتح صفحة الأسعار واختر الباقة الجديدة.'],
      ),
      p('Changing plan in the middle of a billing period is not available yet. Credits you have not used stay in your balance.',
        'تغيير الباقة في منتصف فترة الفوترة غير متاح بعد. والرصيد اللي ما استعملته يفضل في حسابك.'),
      note('Credits bought as top-up packs stay in your account even after you cancel.', 'الرصيد المشترى من باقات الشحن يبقى في حسابك حتى بعد الإلغاء.'),
    ],
    related: ['choosing-a-plan', 'refunds-for-failed-generations', 'delete-your-account'],
  },
  {
    slug: 'top-up-packs',
    category: 'billing',
    title: { en: 'Buying extra credits with top-up packs', ar: 'شراء رصيد إضافي بباقات الشحن' },
    excerpt: { en: 'Run low mid-project? Top up in two clicks without changing your plan.', ar: 'خلص رصيدك في منتصف المشروع؟ اشحن بضغطتين دون تغيير باقتك.' },
    updated: '2026-11-25', minutes: 2,
    body: [
      p('Click your balance in the top bar and choose Top up, or press “Get credits” on any Generate button when you\'re short.',
        'اضغط على رصيدك في الشريط العلوي واختر «شحن»، أو اضغط «احصل على رصيد» على أي زر توليد عندما لا يكفي رصيدك.'),
      ul(
        ['Packs are added to your balance as soon as payment is confirmed.', 'يُضاف الرصيد فور تأكيد الدفع.'],
        ['Top-up credits are used after your monthly allowance.', 'يُستخدم رصيد الشحن بعد رصيدك الشهري.'],
        ['Each purchase gets an invoice in Settings → Billing.', 'لكل عملية شراء فاتورة في الإعدادات ← الفوترة.'],
      ),
    ],
    related: ['what-are-credits', 'choosing-a-plan', 'how-credits-are-charged'],
  },
  {
    slug: 'video-studio-basics',
    category: 'studios',
    title: { en: 'Video studio basics: length, frames and sound', ar: 'أساسيات استوديو الفيديو: المدة والإطارات والصوت' },
    excerpt: { en: 'How duration, resolution and start/end frames affect your clip — and its price.', ar: 'كيف تؤثر المدة والدقة وإطارا البداية والنهاية على مقطعك — وعلى سعره.' },
    updated: '2026-12-01', minutes: 4, popular: true,
    body: [
      p('Video is priced per second, so a 10-second clip costs about twice a 5-second one. Higher resolutions and sound add to the price; the button always shows the total.',
        'يُسعّر الفيديو بالثانية، فمقطع 10 ثوانٍ يكلّف تقريباً ضعف مقطع 5 ثوانٍ. والدقة الأعلى والصوت يرفعان السعر؛ والزر يعرض الإجمالي دائماً.'),
      h('Start and end frames', 'إطار البداية والنهاية'),
      p('Upload or pick an image as the first frame to control exactly how the shot opens. Add an end frame to steer where it lands — great for product reveals.',
        'ارفع صورة أو اخترها كإطار أول لتتحكم في بداية اللقطة بدقة. وأضف إطار نهاية لتوجّه أين تنتهي — ممتاز لاستعراض المنتجات.'),
      h('Tips for smoother motion', 'نصائح لحركة أنعم'),
      ul(
        ['Describe one main movement per shot: “camera slowly pushes in”.', 'صف حركة رئيسية واحدة في كل لقطة: «الكاميرا تقترب ببطء».'],
        ['Start with 5 seconds at 720p to test, then upscale the take you like.', 'ابدأ بـ 5 ثوانٍ بدقة 720p للتجربة، ثم ارفع دقة اللقطة التي تعجبك.'],
        ['Use @mentions to bring a trained character into the scene.', 'استخدم الإشارة @ لإدخال شخصية مدرّبة في المشهد.'],
      ),
    ],
    related: ['tour-of-the-studios', 'characters-and-consent', 'how-credits-are-charged'],
  },
  {
    slug: 'writing-prompts-in-arabic',
    category: 'studios',
    title: { en: 'Writing great prompts in Arabic', ar: 'كيف تكتب وصفاً ممتازاً بالعربي' },
    excerpt: { en: 'VINOM understands Arabic prompts. A few habits make results noticeably better.', ar: 'ڤينوم يفهم الوصف بالعربي. وبعض العادات البسيطة تحسّن النتائج بوضوح.' },
    updated: '2026-11-30', minutes: 3,
    body: [
      p('You can write prompts in Arabic, English or a mix of both. Modern Standard Arabic and Gulf dialect both work.',
        'تقدر تكتب الوصف بالعربي أو الإنجليزي أو بخليط منهما. الفصحى واللهجة الخليجية كلاهما يعمل.'),
      ul(
        ['Be concrete: “a red abaya in a Riyadh street at sunset” beats “nice fashion photo”.', 'كن محدداً: «عباية حمراء في شارع بالرياض وقت الغروب» أفضل من «صورة أزياء جميلة».'],
        ['Name the shot: close-up, wide, from above.', 'سمِّ نوع اللقطة: قريبة، واسعة، من الأعلى.'],
        ['For text inside images, put the exact words in quotes and keep them short.', 'للنص داخل الصورة، ضع الكلمات المطلوبة بين علامتي تنصيص واجعلها قصيرة.'],
        ['Press Enhance to expand a short idea into a detailed prompt you can edit.', 'اضغط «تحسين» ليتحوّل وصفك القصير إلى وصف مفصّل تقدر تعدّله.'],
      ),
    ],
    related: ['create-your-first-image', 'video-studio-basics', 'tour-of-the-studios'],
  },
  {
    slug: 'characters-and-consent',
    category: 'safety',
    title: { en: 'Characters: training a likeness with consent', ar: 'الشخصيات: تدريب ملامح شخص بموافقته' },
    excerpt: { en: 'Train a consistent character from 5–20 photos — only of yourself or people who agreed.', ar: 'درّب شخصية ثابتة من 5 إلى 20 صورة — لنفسك فقط أو لأشخاص وافقوا على ذلك.' },
    updated: '2026-12-06', minutes: 4, popular: true,
    body: [
      p('A Character lets you place the same face in many images and videos by typing its @handle. Because it uses a real person\'s likeness, consent is required.',
        'الشخصية تتيح لك وضع نفس الوجه في صور وفيديوهات كثيرة بكتابة اسمها بعد @. ولأنها تستخدم ملامح شخص حقيقي، فالموافقة شرط أساسي.'),
      h('Before you upload', 'قبل أن ترفع الصور'),
      ul(
        ['Use photos of yourself, or of someone who has clearly agreed to be turned into a character.', 'استخدم صوراً لنفسك، أو لشخص وافق بوضوح على تحويله إلى شخصية.'],
        ['Never train a character of a public figure, a child, or anyone without their permission.', 'لا تدرّب أبداً شخصية لشخصية عامة، أو لطفل، أو لأي أحد دون إذنه.'],
        ['You\'ll be asked to confirm consent with a checkbox. We keep a record of that confirmation.', 'سيُطلب منك تأكيد الموافقة بخانة اختيار، ونحتفظ بسجل لهذا التأكيد.'],
      ),
      h('Removing a character', 'حذف شخصية'),
      p('You can delete a character at any time from its page. If someone believes their likeness was used without consent, they can report it and we\'ll remove it while we review.',
        'تقدر تحذف الشخصية في أي وقت من صفحتها. وإذا رأى شخص أن ملامحه استُخدمت دون موافقته، يمكنه الإبلاغ وسنزيلها أثناء المراجعة.'),
    ],
    related: ['voice-cloning-consent', 'video-studio-basics', 'delete-your-account'],
  },
  {
    slug: 'voice-cloning-consent',
    category: 'safety',
    title: { en: 'Voice cloning and consent', ar: 'استنساخ الصوت والموافقة' },
    excerpt: { en: 'Clone only your own voice, or one you have written permission to use.', ar: 'استنسخ صوتك فقط، أو صوتاً لديك إذن مكتوب باستخدامه.' },
    updated: '2026-12-06', minutes: 3,
    body: [
      p('Voice clone in the Audio studio builds a voice from a short recording. You must tick the consent box confirming the voice is yours or that you have the speaker\'s permission.',
        'ميزة استنساخ الصوت في استوديو الصوت تبني صوتاً من تسجيل قصير. ويجب أن تؤكد بخانة الموافقة أن الصوت صوتك أو أن لديك إذن صاحبه.'),
      ul(
        ['Don\'t use cloned voices to impersonate, deceive or harass anyone.', 'لا تستخدم الأصوات المستنسخة لانتحال الشخصية أو الخداع أو الإساءة لأي أحد.'],
        ['Label synthetic voices when you publish them where people could mistake them for real.', 'وضّح أن الصوت مُولَّد عند نشره في مكان قد يظنه الناس حقيقياً.'],
        ['You can delete a cloned voice at any time; we delete the source recording with it.', 'تقدر تحذف الصوت المستنسخ في أي وقت، ونحذف التسجيل الأصلي معه.'],
      ),
    ],
    related: ['characters-and-consent', 'tour-of-the-studios', 'delete-your-account'],
  },
  {
    slug: 'reset-password',
    category: 'account',
    title: { en: 'Reset your password or recover your account', ar: 'إعادة تعيين كلمة المرور أو استعادة الحساب' },
    excerpt: { en: 'Locked out? Request a reset link — it arrives in a minute and lasts 30 minutes.', ar: 'ما تقدر تدخل؟ اطلب رابط إعادة التعيين — يصلك خلال دقيقة وصلاحيته 30 دقيقة.' },
    updated: '2026-11-15', minutes: 2,
    body: [
      steps(
        ['On the log-in page, choose “Forgot password?”.', 'في صفحة تسجيل الدخول، اختر «نسيت كلمة المرور؟».'],
        ['Enter the email you signed up with.', 'اكتب البريد الذي سجّلت به.'],
        ['Open the link in the email and choose a new password.', 'افتح الرابط في البريد واختر كلمة مرور جديدة.'],
      ),
      p('If you signed up with Google or Apple, use the same button to log in — there\'s no separate password to reset.',
        'إذا سجّلت عبر Google أو Apple، استخدم نفس الزر للدخول — لا توجد كلمة مرور منفصلة لإعادة تعيينها.'),
      note('Didn\'t get the email? Check spam, wait a minute, then resend. Still nothing? Contact support.', 'ما وصلك البريد؟ تفقّد الرسائل غير المرغوبة وانتظر دقيقة ثم أعد الإرسال. وإذا لم يصل، تواصل مع الدعم.'),
    ],
    related: ['delete-your-account', 'api-keys', 'what-are-credits'],
  },
  {
    slug: 'delete-your-account',
    category: 'account',
    title: { en: 'Download your data or delete your account', ar: 'تنزيل بياناتك أو حذف حسابك' },
    excerpt: { en: 'Export everything you made, then delete your account permanently if you choose.', ar: 'صدّر كل ما صنعته، ثم احذف حسابك نهائياً إن أردت.' },
    updated: '2026-11-22', minutes: 3,
    body: [
      p('Go to Settings → Privacy & data to request an export of your generations, uploads and account details. We email you a download link when it\'s ready.',
        'ادخل الإعدادات ← الخصوصية والبيانات لطلب نسخة من توليداتك ومرفوعاتك وبيانات حسابك. وسنرسل لك رابط التنزيل بالبريد عندما تجهز.'),
      h('Deleting your account', 'حذف الحساب'),
      ul(
        ['Settings → Account → Delete account. You\'ll type a confirmation to make sure it\'s intentional.', 'الإعدادات ← الحساب ← حذف الحساب. ستكتب عبارة تأكيد للتأكد أن القرار مقصود.'],
        ['Active subscriptions are cancelled; unused credits can\'t be recovered.', 'تُلغى الاشتراكات الفعّالة، ولا يمكن استرجاع الرصيد غير المستخدم.'],
        ['Your content is removed from VINOM within 30 days, except where the law requires us to keep records.', 'يُزال محتواك من ڤينوم خلال 30 يوماً، إلا ما يلزمنا القانون بالاحتفاظ به.'],
      ),
    ],
    related: ['change-or-cancel-plan', 'reset-password', 'characters-and-consent'],
  },
  {
    slug: 'api-keys',
    category: 'account',
    title: { en: 'Creating and protecting API keys', ar: 'إنشاء مفاتيح الـ API وحمايتها' },
    excerpt: { en: 'Generate keys in Settings, store them safely, and revoke any key you suspect leaked.', ar: 'أنشئ المفاتيح من الإعدادات، واحفظها بأمان، وألغِ أي مفتاح تشك أنه تسرّب.' },
    updated: '2026-12-08', minutes: 2,
    body: [
      p('API keys let your own apps call VINOM. Each request uses credits from the same balance as the website.',
        'مفاتيح الـ API تتيح لتطبيقاتك استدعاء ڤينوم. وكل طلب يستهلك من نفس الرصيد الذي تستخدمه في الموقع.'),
      steps(
        ['Open Settings → API keys and choose Create key.', 'افتح الإعدادات ← مفاتيح API واختر «إنشاء مفتاح».'],
        ['Copy the key right away — it\'s shown only once.', 'انسخ المفتاح فوراً — يظهر مرة واحدة فقط.'],
        ['Store it in your server\'s environment variables, never in front-end code.', 'احفظه في متغيرات البيئة على خادمك، وليس في كود الواجهة أبداً.'],
      ),
      note('If a key leaks, revoke it from the same page. Requests with a revoked key stop working immediately.', 'إذا تسرّب مفتاح، ألغِه من نفس الصفحة. والطلبات بمفتاح ملغى تتوقف فوراً.'),
    ],
    related: ['what-are-credits', 'reset-password', 'how-credits-are-charged'],
  },
];

export const getHelpArticle = (slug: string) => helpArticles.find((a) => a.slug === slug);
