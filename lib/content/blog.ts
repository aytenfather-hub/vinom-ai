import type { L10n } from '@/lib/types';

/**
 * Blog posts (Phase 1: in code; Phase 2: `posts` table managed from /admin/content).
 * Bodies are simple structured blocks so both languages render with the same typography.
 */
export type BlogBlock =
  | { t: 'p'; text: L10n }
  | { t: 'h2'; text: L10n }
  | { t: 'ul' | 'ol'; items: L10n[] }
  | { t: 'quote'; text: L10n }
  | { t: 'tip'; text: L10n }
  | { t: 'prompt'; label?: L10n; text: string };

export type BlogCategory = 'guides' | 'arabic' | 'credits' | 'workflow';

export interface BlogPost {
  slug: string;
  category: BlogCategory;
  title: L10n;
  excerpt: L10n;
  date: string; // ISO day
  author: { name: L10n; role: L10n; seed: string };
  seed: string; // GenArt cover
  blocks: BlogBlock[];
}

const team = { name: { en: 'VINOM Studio Team', ar: 'فريق استوديو VINOM' }, role: { en: 'Product & creative', ar: 'المنتج والإبداع' }, seed: 'vinom-team' };
const editorial = { name: { en: 'VINOM Editorial', ar: 'تحرير VINOM' }, role: { en: 'Guides & tutorials', ar: 'الأدلة والشروحات' }, seed: 'vinom-editorial' };

export const blogPosts: BlogPost[] = [
  {
    slug: 'video-prompts-that-move',
    category: 'guides',
    date: '2026-12-09',
    author: editorial,
    seed: 'blog-video-prompts',
    title: { en: 'Video prompts that actually move', ar: 'أوصاف فيديو تتحرك فعلاً' },
    excerpt: {
      en: 'A still-image prompt describes a picture. A video prompt has to describe time. Here is a five-part structure that gets you usable clips in fewer tries.',
      ar: 'وصف الصورة يرسم لقطة ثابتة، أما وصف الفيديو فلازم يصف الزمن. هذا هيكل من خمسة أجزاء يوصلك لمقاطع صالحة بمحاولات أقل.',
    },
    blocks: [
      { t: 'p', text: {
        en: 'The most common mistake with AI video is writing an image prompt and hoping for motion. "A red sports car in the desert at sunset" gives the model a beautiful frame and no instructions for the next eight seconds — so it guesses, and the guess is usually a slow, aimless drift.',
        ar: 'أكثر خطأ شائع في فيديو الذكاء الاصطناعي هو كتابة وصف صورة وانتظار الحركة. جملة مثل «سيارة رياضية حمراء في الصحراء وقت الغروب» تعطي الموديل لقطة جميلة بدون أي تعليمات للثواني الثماني التالية، فيخمّن، وغالباً يكون التخمين انجرافاً بطيئاً بلا هدف.',
      } },
      { t: 'h2', text: { en: 'The five parts of a video prompt', ar: 'الأجزاء الخمسة لوصف الفيديو' } },
      { t: 'ol', items: [
        { en: 'Subject — who or what, with one or two defining details.', ar: 'الموضوع — من أو ماذا، مع تفصيلة أو اثنتين تميّزه.' },
        { en: 'Action — a verb that changes over time: turns, pours, lifts off, unfolds.', ar: 'الفعل — فعل يتغيّر مع الوقت: يلتفت، يُسكب، ينطلق، ينفتح.' },
        { en: 'Camera — how we watch it: slow push-in, orbit, handheld follow, locked-off wide.', ar: 'الكاميرا — كيف نشاهده: اقتراب بطيء، دوران، تتبّع باليد، لقطة واسعة ثابتة.' },
        { en: 'Light and place — time of day, light source, weather, surface textures.', ar: 'الإضاءة والمكان — وقت اليوم، مصدر الضوء، الطقس، ملمس الأسطح.' },
        { en: 'Pace and ending — what the last second looks like.', ar: 'الإيقاع والنهاية — كيف تبدو الثانية الأخيرة.' },
      ] },
      { t: 'prompt', label: { en: 'Before', ar: 'قبل' }, text: 'A red sports car in the desert at sunset' },
      { t: 'prompt', label: { en: 'After', ar: 'بعد' }, text: 'A red sports car drifts around a dune and kicks up a wave of orange sand, low tracking shot alongside the wheels, sun setting behind it, grains glowing in the backlight, ends on the car stopping as the dust settles' },
      { t: 'p', text: {
        en: 'The second prompt is longer, but every word does a job. The model now knows what moves (the car, the sand), how the camera behaves (low, tracking), what the light does (backlit grains) and where the shot lands (the dust settles).',
        ar: 'الوصف الثاني أطول، لكن كل كلمة فيه لها وظيفة. الموديل صار يعرف ما الذي يتحرك (السيارة والرمل)، وكيف تتصرف الكاميرا (منخفضة وتتبع)، وماذا يفعل الضوء (حبيبات مضاءة من الخلف)، وأين تنتهي اللقطة (يهدأ الغبار).',
      } },
      { t: 'h2', text: { en: 'One action per shot', ar: 'فعل واحد لكل لقطة' } },
      { t: 'p', text: {
        en: 'Five to ten seconds is short. If you ask for a character to walk in, sit down, pour coffee and laugh, you will get a blur of half-finished gestures. Pick the single moment that matters and give it room. Need the whole sequence? Use multi-shot and write one prompt per shot.',
        ar: 'خمس إلى عشر ثوانٍ مدة قصيرة. إذا طلبت أن تدخل الشخصية وتجلس وتسكب القهوة وتضحك، ستحصل على حركات ناقصة متداخلة. اختر اللحظة الوحيدة المهمة وأعطها مساحتها. تحتاج التسلسل كاملاً؟ استخدم تعدد اللقطات واكتب وصفاً لكل لقطة.',
      } },
      { t: 'tip', text: {
        en: 'Start with a camera preset instead of describing the move yourself. Presets add a tested motion description behind the scenes, so your prompt can focus on the subject.',
        ar: 'ابدأ بقالب حركة كاميرا بدل أن تصف الحركة بنفسك. القوالب تضيف وصف حركة مجرّباً في الخلفية، فيتفرغ وصفك للموضوع.',
      } },
      { t: 'h2', text: { en: 'Draft cheap, finish sharp', ar: 'سوّد بتكلفة أقل، وأنهِ بجودة أعلى' } },
      { t: 'p', text: {
        en: 'Explore ideas at 720p and five seconds. Once a prompt gives you the motion you want, rerun it at 1080p or upscale the winner. You spend credits on the version you keep, not on the experiments.',
        ar: 'جرّب أفكارك بدقة 720p ولمدة خمس ثوانٍ. عندما يعطيك الوصف الحركة التي تريدها، أعد تشغيله بدقة 1080p أو كبّر النسخة الفائزة. هكذا تصرف رصيدك على النسخة التي تحتفظ بها، لا على التجارب.',
      } },
    ],
  },
  {
    slug: 'arabic-first-content',
    category: 'arabic',
    date: '2026-11-27',
    author: team,
    seed: 'blog-arabic-first',
    title: { en: 'Arabic-first: making AI visuals that feel local', ar: 'العربي أولاً: صور ذكاء اصطناعي تشبه جمهورك' },
    excerpt: {
      en: 'Generic AI imagery looks like it came from nowhere. Here is how to brief models so your visuals, voices and text feel at home in the Gulf and the wider Arab world.',
      ar: 'صور الذكاء الاصطناعي العامة تبدو وكأنها من لا مكان. هكذا تكتب وصفك لتخرج الصور والأصوات والنصوص قريبة من الخليج والعالم العربي.',
    },
    blocks: [
      { t: 'p', text: {
        en: 'Most image and video models were trained on internet-scale data that leans heavily Western. Ask for "a family having dinner" and you will rarely get a majlis, a dallah or a table full of mezze. That is not a reason to avoid AI — it is a reason to be specific.',
        ar: 'أغلب موديلات الصور والفيديو تدرّبت على بيانات من الإنترنت يغلب عليها الطابع الغربي. اطلب «عائلة تتناول العشاء» ونادراً ما سترى مجلساً أو دلة أو سفرة عامرة بالمقبلات. هذا ليس سبباً لتجنّب الذكاء الاصطناعي، بل سبب لتكون أدق في الوصف.',
      } },
      { t: 'h2', text: { en: 'Name the details, not the stereotype', ar: 'سمِّ التفاصيل، لا الصورة النمطية' } },
      { t: 'p', text: {
        en: 'Words like "Arabian" or "Middle Eastern" pull the model towards clichés: camels, endless dunes, ornate lanterns. Describe what you would actually see instead — the architecture, materials, clothing and light of a real place.',
        ar: 'كلمات مثل «عربي» أو «شرق أوسطي» تسحب الموديل نحو الكليشيهات: جِمال وكثبان بلا نهاية وفوانيس مزخرفة. صف بدلاً من ذلك ما تراه فعلاً: العمارة والخامات والملابس وضوء مكان حقيقي.',
      } },
      { t: 'prompt', text: 'Modern Riyadh apartment living room in the evening, low floor seating with patterned cushions, brass dallah and small cups on a wooden tray, warm lamp light, large window showing city towers, documentary photo' },
      { t: 'h2', text: { en: 'Text inside images', ar: 'النصوص داخل الصور' } },
      { t: 'p', text: {
        en: 'Arabic lettering is still hard for most models: letters get disconnected or mirrored. For anything that must be read — a price, a headline, a logo — generate the visual without text, then add the copy in your editor or in Marketing Studio, where text layers stay editable and right-to-left.',
        ar: 'الكتابة العربية ما زالت صعبة على أغلب الموديلات: الحروف تنفصل أو تنعكس. لأي نص يجب أن يُقرأ — سعر أو عنوان أو شعار — ولّد الصورة بدون نص، ثم أضف الكلام في محرّرك أو في استوديو التسويق، حيث تبقى طبقات النص قابلة للتعديل ومن اليمين لليسار.',
      } },
      { t: 'tip', text: {
        en: 'Leave space for your copy on purpose: add "clean negative space on the right third" to the prompt so the headline has somewhere to sit.',
        ar: 'اترك مساحة لنصك عن قصد: أضف إلى الوصف «مساحة فارغة نظيفة في الثلث الأيمن» ليجد العنوان مكانه.',
      } },
      { t: 'h2', text: { en: 'Voices that sound like your audience', ar: 'أصوات تشبه جمهورك' } },
      { t: 'p', text: {
        en: 'A Gulf audience notices a Levantine voice reading a Saudi ad, and vice versa. When you pick a voice for narration, match the dialect to the market, and write the script in that dialect — not in formal Arabic you expect the voice to "convert".',
        ar: 'الجمهور الخليجي يلاحظ صوتاً شامياً يقرأ إعلاناً سعودياً، والعكس صحيح. عند اختيار صوت للتعليق، طابق اللهجة مع السوق، واكتب النص بتلك اللهجة نفسها، لا بالفصحى وتنتظر من الصوت أن «يحوّلها».',
      } },
      { t: 'ul', items: [
        { en: 'Ramadan and Eid campaigns: show real rituals — iftar tables, family visits, night markets — not generic lanterns.', ar: 'حملات رمضان والعيد: اعرض طقوساً حقيقية — موائد الإفطار وزيارات العائلة وأسواق الليل — لا فوانيس عامة.' },
        { en: 'Modesty: describe clothing explicitly instead of hoping the model infers it.', ar: 'الاحتشام: صف الملابس بوضوح بدل أن تتوقع أن يستنتجها الموديل.' },
        { en: 'Review every frame with someone from your target market before publishing.', ar: 'راجع كل لقطة مع شخص من السوق المستهدف قبل النشر.' },
      ] },
    ],
  },
  {
    slug: 'how-credits-work',
    category: 'credits',
    date: '2026-11-14',
    author: team,
    seed: 'blog-credits',
    title: { en: 'How credits work — and how to make them last', ar: 'كيف يعمل الرصيد، وكيف تجعله يكفيك أطول' },
    excerpt: {
      en: 'Every VINOM button that costs something shows its price first. Here is what goes into that number, what happens when a generation fails, and six habits that stretch your balance.',
      ar: 'كل زر في VINOM يكلّف رصيداً يعرض سعره أولاً. هنا نشرح ما الذي يحدد هذا الرقم، وماذا يحدث عند فشل التوليد، وست عادات تمدّ رصيدك.',
    },
    blocks: [
      { t: 'p', text: {
        en: 'Credits (✦) are a single currency for every tool: images, video, audio and edits. We chose one currency so you can compare costs across tools at a glance, and we show the price on the Generate button before you click — never after.',
        ar: 'الرصيد (✦) عملة واحدة لكل الأدوات: الصور والفيديو والصوت والتعديل. اخترنا عملة واحدة لتقارن التكاليف بين الأدوات بنظرة، ونعرض السعر على زر التوليد قبل الضغط، لا بعده.',
      } },
      { t: 'h2', text: { en: 'What decides the price', ar: 'ما الذي يحدد السعر' } },
      { t: 'p', text: {
        en: 'The cost is the model\u2019s base rate, multiplied by the number of units (images, or seconds of video and audio), multiplied by quality options such as resolution. It is calculated on our servers, so the number you see is the number you pay.',
        ar: 'التكلفة هي السعر الأساسي للموديل، مضروباً في عدد الوحدات (عدد الصور، أو ثواني الفيديو والصوت)، مضروباً في خيارات الجودة مثل الدقة. الحساب يتم على خوادمنا، فالرقم الذي تراه هو الرقم الذي تدفعه.',
      } },
      { t: 'ul', items: [
        { en: 'Changing duration, resolution or the number of results updates the price live.', ar: 'تغيير المدة أو الدقة أو عدد النتائج يحدّث السعر مباشرة.' },
        { en: 'Faster models are usually cheaper per second; 4K and cinematic models cost more.', ar: 'الموديلات الأسرع غالباً أرخص للثانية، وموديلات 4K والسينمائية أغلى.' },
        { en: 'Presets do not add a fee — you pay for the model and settings you choose.', ar: 'القوالب لا تضيف رسوماً، تدفع فقط مقابل الموديل والإعدادات التي تختارها.' },
      ] },
      { t: 'h2', text: { en: 'Failed? You get it back automatically', ar: 'فشل التوليد؟ يرجع رصيدك تلقائياً' } },
      { t: 'p', text: {
        en: 'When you press Generate we reserve the credits, we do not spend them. If the job succeeds, the reservation is captured. If it fails or you cancel it while queued, the full amount returns to your balance and the ledger shows a "Refunded" line. You never need to open a ticket for a failed render.',
        ar: 'عند الضغط على «توليد» نحجز الرصيد ولا نصرفه. إذا نجحت المهمة يُخصم المبلغ المحجوز، وإذا فشلت أو ألغيتها وهي في الانتظار يرجع المبلغ كاملاً إلى رصيدك ويظهر في السجل سطر «مُسترد». لا تحتاج لفتح تذكرة دعم بسبب توليد فاشل.',
      } },
      { t: 'h2', text: { en: 'Six habits that stretch your balance', ar: 'ست عادات تمدّ رصيدك' } },
      { t: 'ol', items: [
        { en: 'Prototype at the lowest resolution and shortest duration.', ar: 'جرّب الفكرة بأقل دقة وأقصر مدة.' },
        { en: 'Generate one result while exploring, four once the prompt is right.', ar: 'ولّد نتيجة واحدة أثناء الاستكشاف، وأربعاً عندما يستقر الوصف.' },
        { en: 'Upscale your favourite instead of regenerating it at 4K.', ar: 'كبّر النتيجة المفضلة بدل إعادة توليدها بدقة 4K.' },
        { en: 'Use image-to-video with a frame you already like — fewer surprises, fewer reruns.', ar: 'استخدم تحويل الصورة إلى فيديو مع إطار يعجبك — مفاجآت أقل وإعادات أقل.' },
        { en: 'Claim your daily free credits and invite friends for referral bonuses.', ar: 'استلم رصيدك المجاني اليومي وادعُ أصدقاءك لتحصل على مكافآت الإحالة.' },
        { en: 'Yearly plans include more credits per dollar than monthly ones.', ar: 'الخطط السنوية تعطيك رصيداً أكثر مقابل كل دولار من الخطط الشهرية.' },
      ] },
      { t: 'tip', text: {
        en: 'Set a low-balance alert in Settings → Credits & usage so a long project never stops halfway.',
        ar: 'فعّل تنبيه انخفاض الرصيد من الإعدادات ← الرصيد والاستخدام، حتى لا يتوقف مشروع طويل في منتصفه.',
      } },
    ],
  },
  {
    slug: 'product-photo-to-ad',
    category: 'workflow',
    date: '2026-10-30',
    author: editorial,
    seed: 'blog-product-ad',
    title: { en: 'From one product photo to a week of ads', ar: 'من صورة منتج واحدة إلى إعلانات أسبوع كامل' },
    excerpt: {
      en: 'A practical workflow for small brands: one clean product shot becomes hero images, a short UGC-style clip and vertical reels — without a studio day.',
      ar: 'طريقة عملية للعلامات الصغيرة: صورة منتج نظيفة واحدة تتحول إلى صور رئيسية ومقطع قصير بأسلوب محتوى المستخدمين وريلز عمودية، بدون يوم تصوير.',
    },
    blocks: [
      { t: 'p', text: {
        en: 'You do not need a full shoot to keep a feed alive. What you need is one honest, well-lit photo of the product and a plan for turning it into variations. Here is the workflow our team uses for small e-commerce brands.',
        ar: 'لا تحتاج جلسة تصوير كاملة لتبقي حسابك نشطاً. ما تحتاجه صورة واحدة صادقة وجيدة الإضاءة للمنتج، وخطة لتحويلها إلى نسخ متعددة. هذه الطريقة التي يستخدمها فريقنا مع المتاجر الإلكترونية الصغيرة.',
      } },
      { t: 'h2', text: { en: '1. Get a clean source', ar: '١. ابدأ بمصدر نظيف' } },
      { t: 'p', text: {
        en: 'Shoot the product on a plain background in daylight, straight on, filling most of the frame. Run Remove background, then keep the cut-out as your master asset. Every later step starts from this file, so your packaging and logo stay accurate.',
        ar: 'صوّر المنتج على خلفية سادة في ضوء النهار، من الأمام مباشرة، بحيث يملأ أغلب الإطار. استخدم «إزالة الخلفية» واحتفظ بالقصاصة كملف رئيسي. كل خطوة لاحقة تبدأ من هذا الملف، فتبقى العبوة والشعار دقيقة.',
      } },
      { t: 'h2', text: { en: '2. Build three scenes', ar: '٢. ابنِ ثلاثة مشاهد' } },
      { t: 'ul', items: [
        { en: 'Hero: studio pedestal, soft gradient, one accent light — for the website and ads.', ar: 'الرئيسية: منصة استوديو وتدرّج ناعم وضوء مميّز واحد — للموقع والإعلانات.' },
        { en: 'Lifestyle: the product in use, in a real place your customer recognises.', ar: 'نمط الحياة: المنتج أثناء الاستخدام في مكان حقيقي يعرفه عميلك.' },
        { en: 'Flat lay: top-down arrangement with related props — great for carousels.', ar: 'من الأعلى: ترتيب علوي مع إكسسوارات مرتبطة — ممتاز للمنشورات المتعددة.' },
      ] },
      { t: 'h2', text: { en: '3. Animate the winners', ar: '٣. حرّك الأفضل' } },
      { t: 'p', text: {
        en: 'Take the best still from each scene into the video studio as a start frame. Product Spin and Splash Shot presets work well for heroes; a slow Dolly In suits lifestyle shots. Keep clips at five seconds — that is enough for a reel hook.',
        ar: 'خذ أفضل صورة من كل مشهد إلى استوديو الفيديو كإطار بداية. قالبا «دوران المنتج» و«لقطة رذاذ» يناسبان الصور الرئيسية، و«دخول دولي» البطيء يناسب لقطات نمط الحياة. اجعل المقاطع خمس ثوانٍ، فهي كافية لجذب الانتباه في الريلز.',
      } },
      { t: 'h2', text: { en: '4. Reframe for every placement', ar: '٤. أعد التأطير لكل منصة' } },
      { t: 'p', text: {
        en: 'Use Reframe to 9:16 for stories and reels, keep 1:1 or 4:5 for the feed and 16:9 for YouTube and your site. Then let Marketing Studio add the hook text and price in your brand fonts.',
        ar: 'استخدم «إعادة التأطير إلى 9:16» للستوري والريلز، واحتفظ بـ 1:1 أو 4:5 للمنشورات، و16:9 ليوتيوب وموقعك. ثم دع استوديو التسويق يضيف نص الجذب والسعر بخطوط علامتك.',
      } },
      { t: 'quote', text: {
        en: 'The goal is not to fake a product. It is to show the real product in more places than one camera day allows.',
        ar: 'الهدف ليس تزييف المنتج، بل عرض المنتج الحقيقي في أماكن أكثر مما يسمح به يوم تصوير واحد.',
      } },
      { t: 'tip', text: {
        en: 'Always compare the generated packaging with the real one. If a label is wrong, fix it with Inpaint rather than shipping it.',
        ar: 'قارن دائماً العبوة المولّدة بالعبوة الحقيقية. إذا كان الملصق خاطئاً، أصلحه بأداة الإصلاح الموضعي بدل نشره كما هو.',
      } },
    ],
  },
  {
    slug: 'camera-moves-cheat-sheet',
    category: 'guides',
    date: '2026-10-16',
    author: editorial,
    seed: 'blog-camera-moves',
    title: { en: 'Camera moves cheat sheet: what each one says', ar: 'دليل حركات الكاميرا: ماذا تقول كل حركة' },
    excerpt: {
      en: 'Every camera move carries a feeling. Pick the move for the emotion you want, not because it looks cool — here is a quick guide to the most useful ones.',
      ar: 'كل حركة كاميرا تحمل إحساساً. اختر الحركة حسب الشعور الذي تريده، لا لأنها تبدو جميلة فقط. هذا دليل سريع لأكثر الحركات فائدة.',
    },
    blocks: [
      { t: 'p', text: {
        en: 'Film language existed long before AI, and it still works. Audiences read camera movement instinctively: moving closer feels intimate, rising up feels grand, shaky handheld feels real. Use that to your advantage.',
        ar: 'لغة السينما موجودة قبل الذكاء الاصطناعي بزمن طويل، وما زالت تعمل. الجمهور يقرأ حركة الكاميرا بالفطرة: الاقتراب يعطي إحساساً بالقرب، والارتفاع يعطي فخامة، والكاميرا المهتزة باليد تعطي واقعية. استفد من ذلك.',
      } },
      { t: 'h2', text: { en: 'Moves that build focus', ar: 'حركات تبني التركيز' } },
      { t: 'ul', items: [
        { en: 'Dolly in — draws the viewer towards a reveal or an emotion. Perfect for product details and faces.', ar: 'دخول دولي — يجذب المشاهد نحو كشف أو شعور. مثالي لتفاصيل المنتج والوجوه.' },
        { en: 'Crash zoom — sudden emphasis, comedic or dramatic. Use once per video, not more.', ar: 'تقريب صادم — تأكيد مفاجئ، كوميدي أو درامي. استخدمه مرة واحدة في الفيديو لا أكثر.' },
        { en: 'Rack focus — shifts attention between two subjects without cutting.', ar: 'تبديل التركيز — ينقل الانتباه بين عنصرين بدون قطع.' },
      ] },
      { t: 'h2', text: { en: 'Moves that show scale', ar: 'حركات تُظهر الحجم' } },
      { t: 'ul', items: [
        { en: 'Crane up — lifts away from the subject to reveal the world around it. Great endings.', ar: 'رافعة للأعلى — ترتفع عن الموضوع لتكشف العالم حوله. نهاية ممتازة.' },
        { en: 'Aerial reveal — establishes location: a city, a coastline, a venue.', ar: 'كشف جوي — يعرّف بالمكان: مدينة أو ساحل أو موقع حدث.' },
        { en: 'Dolly out — the opposite of a push-in; isolation, endings, "the world is bigger than you".', ar: 'خروج دولي — عكس الاقتراب؛ يعطي عزلة أو خاتمة أو إحساس «العالم أكبر منك».' },
      ] },
      { t: 'h2', text: { en: 'Moves that add energy', ar: 'حركات تضيف طاقة' } },
      { t: 'ul', items: [
        { en: 'Orbit — circles the subject; makes products and characters feel heroic.', ar: 'دوران — تدور حول الموضوع؛ تجعل المنتج أو الشخصية بطلاً.' },
        { en: 'FPV drone — fast, swooping flight; action, sports, travel.', ar: 'درون FPV — طيران سريع ومنقضّ؛ للأكشن والرياضة والسفر.' },
        { en: 'Whip pan — a snap between two moments; also a great hidden transition.', ar: 'التفاف سريع — قفزة بين لحظتين، وهو أيضاً انتقال خفي ممتاز.' },
        { en: 'Handheld follow — documentary realism; UGC ads and behind-the-scenes.', ar: 'تتبّع باليد — واقعية وثائقية؛ لإعلانات محتوى المستخدمين وكواليس العمل.' },
      ] },
      { t: 'tip', text: {
        en: 'Combine one move with one subject action. "Orbit around a perfume bottle as mist rises" works; "orbit while zooming while the bottle spins" fights itself.',
        ar: 'اجمع حركة واحدة مع فعل واحد للموضوع. «دوران حول زجاجة عطر بينما يتصاعد الرذاذ» ينجح، أما «دوران مع تقريب بينما تدور الزجاجة» فيتعارض مع نفسه.',
      } },
      { t: 'prompt', text: 'Slow orbit around a glass perfume bottle on black marble, fine mist rising and catching a single rim light, deep shadows, elegant and calm' },
    ],
  },
  {
    slug: 'consistent-characters',
    category: 'workflow',
    date: '2026-09-29',
    author: team,
    seed: 'blog-characters',
    title: { en: 'Keeping the same face across every shot', ar: 'نفس الوجه في كل لقطة' },
    excerpt: {
      en: 'Series, ads and short films fall apart when the hero changes face between shots. Here is how character training, references and @mentions keep them consistent — responsibly.',
      ar: 'المسلسلات والإعلانات والأفلام القصيرة تنهار إذا تغيّر وجه البطل بين اللقطات. هكذا يحافظ تدريب الشخصيات والمراجع والإشارات @ على الثبات، وبمسؤولية.',
    },
    blocks: [
      { t: 'p', text: {
        en: 'Text alone cannot pin down a face. "A woman in her thirties with short dark hair" describes millions of people, so every generation picks a different one. To tell a story across shots, the model needs to see who your character is.',
        ar: 'النص وحده لا يثبّت الوجه. جملة «امرأة في الثلاثينات بشعر قصير داكن» تصف ملايين الناس، فكل توليد يختار شخصاً مختلفاً. لتروي قصة عبر عدة لقطات، يحتاج الموديل أن يرى من هي شخصيتك.',
      } },
      { t: 'h2', text: { en: 'Train a character once', ar: 'درّب الشخصية مرة واحدة' } },
      { t: 'p', text: {
        en: 'In Characters, upload 5 to 20 photos of the same person: different angles, expressions and lighting, with the face clearly visible. Variety matters more than quantity — ten varied photos beat twenty selfies from the same angle.',
        ar: 'في قسم الشخصيات، ارفع من 5 إلى 20 صورة لنفس الشخص: زوايا وتعابير وإضاءة مختلفة، والوجه واضح. التنوّع أهم من العدد؛ عشر صور متنوعة أفضل من عشرين سيلفي من نفس الزاوية.',
      } },
      { t: 'ul', items: [
        { en: 'Include at least one profile and one three-quarter view.', ar: 'ضمّن صورة جانبية واحدة على الأقل وصورة بزاوية ثلاثة أرباع.' },
        { en: 'Avoid sunglasses, heavy filters and group photos.', ar: 'تجنّب النظارات الشمسية والفلاتر الثقيلة وصور المجموعات.' },
        { en: 'Keep hair and distinctive features consistent with how the character should look.', ar: 'حافظ على الشعر والملامح المميزة كما يجب أن تظهر الشخصية.' },
      ] },
      { t: 'h2', text: { en: 'Call them by handle', ar: 'نادِها باسمها' } },
      { t: 'p', text: {
        en: 'Once trained, your character gets a handle like @nora. Type it in any prompt — image, video or Film Studio — and the model uses the trained identity while you direct the scene, wardrobe and action.',
        ar: 'بعد التدريب تحصل شخصيتك على اسم مثل @nora. اكتبه في أي وصف — صورة أو فيديو أو استوديو الأفلام — ويستخدم الموديل الهوية المدرّبة بينما توجّه أنت المشهد والملابس والحركة.',
      } },
      { t: 'prompt', text: '@nora walks through a busy night souq, warm lantern light, handheld follow from behind, she turns and smiles at the camera' },
      { t: 'h2', text: { en: 'Consent is not optional', ar: 'الموافقة ليست اختيارية' } },
      { t: 'p', text: {
        en: 'Only train characters from photos of yourself or of people who have explicitly agreed. We ask you to confirm consent before training, and we do not allow characters of public figures. Synthetic characters you designed yourself are always fine.',
        ar: 'درّب الشخصيات فقط من صورك أنت أو صور أشخاص وافقوا صراحة. نطلب منك تأكيد الموافقة قبل التدريب، ولا نسمح بشخصيات المشاهير. الشخصيات المصممة بالكامل من خيالك مسموحة دائماً.',
      } },
      { t: 'tip', text: {
        en: 'Generate a "character sheet" first — front, side and back views on a plain background — and reuse it as a reference for wardrobe consistency.',
        ar: 'ولّد أولاً «ورقة شخصية» — منظر أمامي وجانبي وخلفي على خلفية سادة — وأعد استخدامها كمرجع لثبات الملابس.',
      } },
    ],
  },
];

export const getPost = (slug: string) => blogPosts.find((p) => p.slug === slug);

/** Words per minute: ~220 for English, ~180 for Arabic (rounded up). */
export function readingMinutes(post: BlogPost, locale: string) {
  const lang = locale === 'ar' ? 'ar' : 'en';
  let words = 0;
  const count = (s: string) => (words += s.split(/\s+/).filter(Boolean).length);
  count(post.title[lang]);
  for (const b of post.blocks) {
    if (b.t === 'ul' || b.t === 'ol') b.items.forEach((i) => count(i[lang]));
    else if (b.t === 'prompt') count(b.text);
    else if ('text' in b) count(b.text[lang]);
  }
  return Math.max(1, Math.ceil(words / (lang === 'ar' ? 180 : 220)));
}

/** Same category first, then most recent. */
export function relatedPosts(post: BlogPost, limit = 3) {
  return blogPosts
    .filter((p) => p.slug !== post.slug)
    .sort((a, b) => Number(b.category === post.category) - Number(a.category === post.category) || b.date.localeCompare(a.date))
    .slice(0, limit);
}
