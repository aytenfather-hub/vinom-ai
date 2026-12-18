import type { L10n } from '@/lib/types';

/**
 * Legal documents (bilingual). DRAFT TEMPLATES for Phase 1 — must be reviewed by a qualified lawyer
 * (incl. KSA PDPL / UAE PDPL / GDPR as applicable) before launch. UI chrome lives in messages/{locale}/legal.json.
 */

export const legalDocs = ['terms', 'privacy', 'acceptable-use', 'refunds'] as const;
export type LegalDocId = (typeof legalDocs)[number];

export type LegalBlock = { type: 'p'; text: L10n } | { type: 'ul'; items: L10n[] };
export interface LegalSection { id: string; title: L10n; blocks: LegalBlock[] }
export interface LegalDoc { id: LegalDocId; title: L10n; intro: L10n; updated: string; sections: LegalSection[] }

const p = (en: string, ar: string): LegalBlock => ({ type: 'p', text: { en, ar } });
const ul = (...items: [string, string][]): LegalBlock => ({ type: 'ul', items: items.map(([en, ar]) => ({ en, ar })) });
const s = (id: string, en: string, ar: string, ...blocks: LegalBlock[]): LegalSection => ({ id, title: { en, ar }, blocks });

const terms: LegalDoc = {
  id: 'terms',
  title: { en: 'Terms of Service', ar: 'شروط الخدمة' },
  intro: {
    en: 'These terms govern your use of VINOM AI — our website, studios, API and related services. By creating an account or using VINOM, you agree to them.',
    ar: 'تنظّم هذه الشروط استخدامك لـ VINOM AI — موقعنا واستوديوهاتنا والـ API والخدمات المرتبطة بها. بإنشائك حساباً أو استخدامك ڤينوم فإنك توافق عليها.',
  },
  updated: '2026-12-01',
  sections: [
    s('account', 'Your account', 'حسابك',
      p('You must be at least 18, or the age of majority where you live, to create an account. You are responsible for keeping your login details safe and for everything that happens under your account.',
        'يجب أن يكون عمرك 18 سنة على الأقل، أو سن الرشد في بلدك، لإنشاء حساب. وأنت مسؤول عن حماية بيانات دخولك وعن كل ما يحدث من خلال حسابك.'),
      p('Business accounts may add team members. The account owner is responsible for their members\' use of the service.',
        'يمكن لحسابات الأعمال إضافة أعضاء فريق، ويكون مالك الحساب مسؤولاً عن استخدام أعضائه للخدمة.')),
    s('service', 'The service', 'الخدمة',
      p('VINOM lets you generate images, video and audio with AI models — some built by us and some provided by third parties. Models, features and prices can change as the technology evolves; we\'ll give notice of material changes.',
        'يتيح لك ڤينوم توليد الصور والفيديو والصوت بنماذج ذكاء اصطناعي — بعضها من تطويرنا وبعضها من مزوّدين خارجيين. وقد تتغيّر النماذج والميزات والأسعار مع تطوّر التقنية، وسنُشعرك بأي تغيير جوهري.'),
      p('AI output is generated automatically and can be inaccurate, unexpected or similar to output created for others. Review results before relying on or publishing them.',
        'نتائج الذكاء الاصطناعي تُولَّد آلياً وقد تكون غير دقيقة أو غير متوقعة أو مشابهة لنتائج صُنعت لغيرك. راجع النتائج قبل الاعتماد عليها أو نشرها.')),
    s('credits', 'Credits and payments', 'الرصيد والمدفوعات',
      ul(
        ['Generations are paid with credits (✦). The cost is shown before you start each job.', 'تُدفع التوليدات بالرصيد (✦)، وتظهر التكلفة قبل بدء كل عملية.'],
        ['Subscription credits renew each billing period and do not roll over unless your plan says so. Top-up credits do not expire while your account is active.', 'يتجدد رصيد الاشتراك مع كل فترة فوترة ولا يُرحَّل ما لم تنص باقتك على ذلك. أما رصيد الشحن فلا تنتهي صلاحيته ما دام حسابك فعّالاً.'],
        ['Credits have no cash value and cannot be transferred or sold.', 'الرصيد ليس له قيمة نقدية ولا يمكن تحويله أو بيعه.'],
        ['Subscriptions renew automatically until cancelled. Refunds follow our Refund Policy.', 'تتجدد الاشتراكات تلقائياً حتى إلغائها، ويخضع الاسترداد لسياسة الاسترداد.'],
      )),
    s('content', 'Your content and ownership', 'محتواك وملكيته',
      p('You keep the rights you have in the prompts, images, audio and video you upload ("Inputs"). Subject to these terms and your plan, you own the results you generate ("Outputs") to the extent the law allows. Commercial use requires a paid plan.',
        'تحتفظ بحقوقك في الأوصاف والصور والأصوات والفيديوهات التي ترفعها («المدخلات»). ومع مراعاة هذه الشروط وباقتك، تملك النتائج التي تولّدها («المخرجات») بالقدر الذي يسمح به القانون. ويتطلب الاستخدام التجاري باقة مدفوعة.'),
      p('You give VINOM a limited licence to host, process and display your Inputs and Outputs only to run and improve the service for you, and — if you choose to share to the community — to show them publicly. We do not use your private content to train models without your opt-in.',
        'تمنح ڤينوم ترخيصاً محدوداً لاستضافة مدخلاتك ومخرجاتك ومعالجتها وعرضها، فقط لتشغيل الخدمة وتحسينها لك، ولعرضها علناً إذا اخترت مشاركتها مع المجتمع. ولا نستخدم محتواك الخاص لتدريب النماذج دون موافقتك.')),
    s('likeness', 'Likeness, voice and consent', 'الملامح والصوت والموافقة',
      p('Features that use a real person\'s face or voice — such as Characters and Voice clone — may only be used with your own likeness or with the documented, informed consent of the person shown or heard. You confirm this each time you create one.',
        'الميزات التي تستخدم وجه أو صوت شخص حقيقي — مثل الشخصيات واستنساخ الصوت — لا تُستخدم إلا بملامحك أنت، أو بموافقة موثّقة ومستنيرة من الشخص الظاهر أو المسموع. وتؤكد ذلك في كل مرة تنشئ فيها واحدة.'),
      p('We may ask for proof of consent and may remove a character or voice, or suspend an account, if consent is missing or withdrawn.',
        'قد نطلب إثباتاً للموافقة، وقد نحذف الشخصية أو الصوت أو نعلّق الحساب إذا غابت الموافقة أو سُحبت.')),
    s('rules', 'Acceptable use', 'الاستخدام المقبول',
      p('You agree to follow our Acceptable Use Policy. We may block prompts, remove content or suspend accounts that break it.',
        'توافق على الالتزام بسياسة الاستخدام المقبول. ويحق لنا حظر الأوصاف أو إزالة المحتوى أو تعليق الحسابات المخالفة لها.')),
    s('termination', 'Suspension and termination', 'التعليق والإنهاء',
      p('You can close your account at any time. We may suspend or close accounts that break these terms, create legal risk or harm other users, and will explain why where we can.',
        'تقدر إغلاق حسابك في أي وقت. ويحق لنا تعليق أو إغلاق الحسابات التي تخالف هذه الشروط أو تسبب مخاطر قانونية أو تضر بالمستخدمين الآخرين، وسنوضح السبب متى أمكن.')),
    s('liability', 'Disclaimers and liability', 'إخلاء المسؤولية وحدودها',
      p('The service is provided "as is". To the extent the law allows, VINOM is not liable for indirect or consequential losses, and our total liability is limited to the amount you paid us in the 12 months before the claim.',
        'تُقدَّم الخدمة «كما هي». وبالقدر الذي يسمح به القانون، لا يتحمل ڤينوم المسؤولية عن الخسائر غير المباشرة أو التبعية، وتقتصر مسؤوليتنا الإجمالية على ما دفعته لنا خلال الـ 12 شهراً السابقة للمطالبة.')),
    s('law', 'Governing law and changes', 'القانون الحاكم والتعديلات',
      p('These terms are governed by the laws of the jurisdiction named in your order form or, if none, the place where VINOM\'s operating company is registered. We\'ll notify you of material changes at least 14 days before they take effect.',
        'تخضع هذه الشروط لقوانين الجهة المذكورة في نموذج طلبك، أو — إن لم توجد — مكان تسجيل الشركة المشغّلة لـ ڤينوم. وسنُخطرك بأي تعديل جوهري قبل 14 يوماً على الأقل من سريانه.')),
  ],
};

const privacy: LegalDoc = {
  id: 'privacy',
  title: { en: 'Privacy Policy', ar: 'سياسة الخصوصية' },
  intro: {
    en: 'This policy explains what personal data VINOM collects, why, and the choices you have. We collect only what we need to run the service.',
    ar: 'توضح هذه السياسة ما البيانات الشخصية التي يجمعها ڤينوم، ولماذا، وما الخيارات المتاحة لك. نحن لا نجمع إلا ما نحتاجه لتشغيل الخدمة.',
  },
  updated: '2026-12-01',
  sections: [
    s('collect', 'What we collect', 'ما نجمعه',
      ul(
        ['Account data: name, email, password hash, linked Google/Apple identity, language and settings.', 'بيانات الحساب: الاسم، والبريد، وتجزئة كلمة المرور، وحساب Google/Apple المرتبط، واللغة والإعدادات.'],
        ['Content: prompts, uploads, references, character photos, voice samples and generated results.', 'المحتوى: الأوصاف، والمرفوعات، والمراجع، وصور الشخصيات، وعيّنات الصوت، والنتائج المولّدة.'],
        ['Billing data: plan, invoices and the last digits of your card (full card numbers are handled by our payment provider).', 'بيانات الفوترة: الباقة، والفواتير، وآخر أرقام بطاقتك (أرقام البطاقة كاملة يتعامل معها مزوّد الدفع).'],
        ['Usage data: device, approximate location from IP, pages visited and feature usage, to keep the service secure and improve it.', 'بيانات الاستخدام: الجهاز، والموقع التقريبي من عنوان IP، والصفحات والميزات المستخدمة، لحماية الخدمة وتحسينها.'],
      )),
    s('use', 'How we use it', 'كيف نستخدمها',
      ul(
        ['To run generations and deliver your results.', 'لتنفيذ التوليدات وتسليم نتائجك.'],
        ['To bill you, prevent fraud and keep accounts secure.', 'لإصدار الفواتير، ومنع الاحتيال، وحماية الحسابات.'],
        ['To enforce our policies, including automated and human safety review.', 'لتطبيق سياساتنا، بما في ذلك المراجعة الآلية والبشرية للأمان.'],
        ['To send service messages and — only if you agree — product news.', 'لإرسال رسائل الخدمة، والأخبار التسويقية فقط إذا وافقت.'],
      )),
    s('biometric', 'Faces and voices', 'الوجوه والأصوات',
      p('Character photos and voice samples can be sensitive. We process them only to build the character or voice you asked for, keep a record of your consent confirmation, and delete the source files when you delete the character or voice.',
        'صور الشخصيات وعيّنات الصوت قد تكون بيانات حساسة. نعالجها فقط لبناء الشخصية أو الصوت الذي طلبته، ونحتفظ بسجل لتأكيد موافقتك، ونحذف الملفات الأصلية عند حذفك للشخصية أو الصوت.')),
    s('training', 'Model training', 'تدريب النماذج',
      p('We do not use your private content to train AI models unless you turn on the training option in Settings → Privacy & data. Content you publish to the community may be used to improve recommendations.',
        'لا نستخدم محتواك الخاص لتدريب نماذج الذكاء الاصطناعي إلا إذا فعّلت خيار التدريب من الإعدادات ← الخصوصية والبيانات. وقد يُستخدم المحتوى الذي تنشره في المجتمع لتحسين الاقتراحات.')),
    s('sharing', 'Who we share it with', 'مع من نشاركها',
      p('We share data only with providers that help us run VINOM — cloud hosting, AI model providers, payments, email and analytics — under contracts that limit their use of it. We never sell your personal data.',
        'نشارك البيانات فقط مع مزوّدين يساعدوننا في تشغيل ڤينوم — الاستضافة السحابية، ومزوّدي النماذج، والدفع، والبريد، والتحليلات — بموجب عقود تقيّد استخدامهم لها. ولا نبيع بياناتك الشخصية أبداً.')),
    s('retention', 'Retention and transfers', 'مدة الاحتفاظ ونقل البيانات',
      p('Deleted items stay in Trash for 30 days, then are removed. Account data is deleted within 30 days of account deletion, except records we must keep by law (such as invoices). Data may be processed outside your country with appropriate safeguards.',
        'تبقى العناصر المحذوفة في سلة المحذوفات 30 يوماً ثم تُزال. وتُحذف بيانات الحساب خلال 30 يوماً من حذفه، باستثناء السجلات التي يلزمنا القانون بالاحتفاظ بها (مثل الفواتير). وقد تُعالج البيانات خارج بلدك مع ضمانات مناسبة.')),
    s('rights', 'Your rights', 'حقوقك',
      p('Depending on where you live, you can access, correct, export or delete your data, object to some processing and withdraw consent. Use Settings → Privacy & data, or contact us. You may also complain to your local data protection authority.',
        'بحسب مكان إقامتك، يحق لك الوصول إلى بياناتك وتصحيحها وتصديرها وحذفها، والاعتراض على بعض المعالجة، وسحب موافقتك. استخدم الإعدادات ← الخصوصية والبيانات أو تواصل معنا. ويحق لك أيضاً تقديم شكوى إلى الجهة المختصة بحماية البيانات في بلدك.')),
    s('cookies', 'Cookies', 'ملفات تعريف الارتباط',
      p('We use essential cookies to keep you signed in and remember your language and theme, and optional analytics cookies only with your consent.',
        'نستخدم ملفات تعريف ارتباط أساسية لإبقائك مسجّلاً وتذكّر لغتك ومظهرك، وملفات تحليلية اختيارية فقط بموافقتك.')),
  ],
};

const acceptableUse: LegalDoc = {
  id: 'acceptable-use',
  title: { en: 'Acceptable Use Policy', ar: 'سياسة الاستخدام المقبول' },
  intro: {
    en: 'VINOM is for making things people are glad to see. These rules keep creators, the people in their work, and the community safe.',
    ar: 'ڤينوم وُجد لصناعة أشياء يسعد الناس برؤيتها. وهذه القواعد تحمي المبدعين، والأشخاص الظاهرين في أعمالهم، والمجتمع كله.',
  },
  updated: '2026-12-01',
  sections: [
    s('never', 'Never allowed', 'ممنوع تماماً',
      ul(
        ['Sexual content involving minors, in any form. We report it to the authorities.', 'أي محتوى جنسي يتعلق بالقُصّر، بأي شكل. ونبلّغ عنه الجهات المختصة.'],
        ['Non-consensual intimate imagery, or sexual content of real people.', 'الصور الحميمة دون موافقة، أو المحتوى الجنسي لأشخاص حقيقيين.'],
        ['Content that promotes terrorism, violent extremism or credible threats.', 'المحتوى الذي يروّج للإرهاب أو التطرف العنيف أو التهديدات الجدية.'],
        ['Instructions or imagery designed to help make weapons capable of mass harm.', 'التعليمات أو الصور المصممة للمساعدة في صنع أسلحة قادرة على إيقاع ضرر واسع.'],
      )),
    s('people', 'Real people, likeness and voice', 'الأشخاص الحقيقيون والملامح والصوت',
      ul(
        ['Only create Characters or voice clones of yourself or of people who gave informed consent.', 'لا تنشئ شخصيات أو أصواتاً مستنسخة إلا لنفسك أو لأشخاص أعطوا موافقة مستنيرة.'],
        ['No impersonation intended to deceive — fake endorsements, fake statements or fraud.', 'لا انتحال للشخصية بقصد الخداع — كالتأييد المزيّف أو التصريحات المفبركة أو الاحتيال.'],
        ['No deceptive deepfakes of public figures about elections, news events or public safety.', 'لا مقاطع مزيّفة مضللة لشخصيات عامة حول الانتخابات أو الأحداث الإخبارية أو السلامة العامة.'],
        ['No harassment, bullying or degrading content about identifiable people.', 'لا مضايقة أو تنمّر أو محتوى مهين لأشخاص يمكن التعرف عليهم.'],
      )),
    s('ip', 'Other people\'s rights', 'حقوق الآخرين',
      p('Don\'t upload content you don\'t have the right to use, and don\'t generate content meant to pass off someone else\'s trademarks, characters or brand as your own.',
        'لا ترفع محتوى لا تملك حق استخدامه، ولا تولّد محتوى يهدف إلى نسب علامات تجارية أو شخصيات أو هوية جهة أخرى إليك.')),
    s('labels', 'Labelling AI content', 'توضيح المحتوى المولَّد',
      p('When realistic AI content could be mistaken for real footage or a real person\'s voice, label it as AI-generated where you publish it. Free plan outputs carry a VINOM watermark — don\'t remove it.',
        'عندما يمكن أن يُظن المحتوى الواقعي المولَّد أنه تصوير حقيقي أو صوت شخص حقيقي، وضّح أنه مولَّد بالذكاء الاصطناعي حيثما تنشره. ومخرجات الباقة المجانية تحمل علامة ڤينوم المائية — لا تُزلها.')),
    s('platform', 'Using the platform fairly', 'الاستخدام العادل للمنصة',
      ul(
        ['Don\'t try to bypass safety filters, credit checks or rate limits.', 'لا تحاول تجاوز فلاتر الأمان أو فحوصات الرصيد أو حدود الطلبات.'],
        ['Don\'t share accounts or resell access without a Business or API agreement.', 'لا تشارك الحسابات أو تعيد بيع الوصول دون اتفاقية أعمال أو API.'],
        ['Don\'t scrape the site or attack our systems.', 'لا تستخرج بيانات الموقع آلياً ولا تهاجم أنظمتنا.'],
      )),
    s('enforcement', 'Enforcement and reporting', 'التطبيق والإبلاغ',
      p('We use automated checks and human review. Depending on severity, we may block a prompt, remove content, restrict features or close an account. Report content from any result\'s menu, or email safety@vinomai.com. You can appeal decisions through the Help center.',
        'نعتمد على فحوصات آلية ومراجعة بشرية. وبحسب خطورة المخالفة، قد نحظر الوصف أو نزيل المحتوى أو نقيّد الميزات أو نغلق الحساب. أبلغ عن أي محتوى من قائمة النتيجة، أو راسل safety@vinomai.com. وتقدر الاعتراض على القرارات عبر مركز المساعدة.')),
  ],
};

const refunds: LegalDoc = {
  id: 'refunds',
  title: { en: 'Refund Policy', ar: 'سياسة الاسترداد' },
  intro: {
    en: 'We want you to pay only for results you actually receive. Here\'s how refunds work for credits, subscriptions and top-ups.',
    ar: 'نريدك أن تدفع فقط مقابل النتائج التي تحصل عليها فعلاً. إليك كيف يعمل الاسترداد للرصيد والاشتراكات وباقات الشحن.',
  },
  updated: '2026-12-01',
  sections: [
    s('failed', 'Failed generations — automatic', 'التوليد الفاشل — استرداد تلقائي',
      p('Credits are reserved when a job starts and only spent when the result is delivered. If a generation fails, times out, is cancelled or is blocked by safety checks before producing a result, the full credit amount is returned automatically and shown as "Refunded" in your history.',
        'يُحجز الرصيد عند بدء العملية ولا يُخصم إلا عند تسليم النتيجة. وإذا فشل التوليد أو تجاوز الوقت أو أُلغي أو أوقفته فحوصات الأمان قبل أن يُنتج نتيجة، يعود الرصيد كاملاً تلقائياً ويظهر بعبارة «تم الرد» في سجلك.')),
    s('defective', 'Defective results — on request', 'النتائج المعطوبة — بطلب',
      p('If a delivered result is technically broken (for example a blank or corrupted file), contact support within 14 days with the generation link. If we confirm the fault is on our side, we return the credits.',
        'إذا كانت النتيجة المسلَّمة معطوبة تقنياً (مثل ملف فارغ أو تالف)، تواصل مع الدعم خلال 14 يوماً مع رابط التوليد. وإذا تأكدنا أن الخلل من جهتنا، نعيد الرصيد.'),
      p('Results that work but don\'t match your taste aren\'t refundable — creative AI output varies by nature.',
        'النتائج السليمة التي لم تعجبك لا تُسترد — فطبيعة مخرجات الذكاء الاصطناعي الإبداعية متفاوتة.')),
    s('subscriptions', 'Subscriptions', 'الاشتراكات',
      ul(
        ['New subscriptions: if you haven\'t used any of the plan\'s credits, you can request a full refund within 7 days of purchase.', 'الاشتراكات الجديدة: إذا لم تستخدم أي رصيد من الباقة، يحق لك طلب استرداد كامل خلال 7 أيام من الشراء.'],
        ['Renewals: cancel before the renewal date to avoid being charged. Renewals with unused credits may be refunded within 48 hours on request.', 'التجديد: ألغِ قبل تاريخ التجديد لتجنّب الخصم. ويمكن استرداد التجديد الذي لم يُستخدم رصيده خلال 48 ساعة بطلب.'],
        ['Cancelling stops future renewals; it doesn\'t refund the current period, which stays active until it ends.', 'الإلغاء يوقف التجديدات القادمة ولا يسترد الفترة الحالية، التي تبقى فعّالة حتى نهايتها.'],
      )),
    s('topups', 'Top-up packs', 'باقات الشحن',
      p('Unused top-up packs can be refunded within 14 days of purchase. Partly used packs aren\'t refundable.',
        'يمكن استرداد باقات الشحن غير المستخدمة خلال 14 يوماً من الشراء. أما الباقات المستخدمة جزئياً فلا تُسترد.')),
    s('how', 'How to request a refund', 'كيف تطلب الاسترداد',
      p('Contact us from the Help center or Contact page with your account email and invoice number. We reply within 3 business days, and approved refunds go back to the original payment method within 5–10 business days.',
        'تواصل معنا من مركز المساعدة أو صفحة التواصل، مع بريد حسابك ورقم الفاتورة. نرد خلال 3 أيام عمل، وتعود المبالغ المعتمدة إلى وسيلة الدفع الأصلية خلال 5 إلى 10 أيام عمل.')),
    s('law', 'Your statutory rights', 'حقوقك النظامية',
      p('Nothing in this policy limits rights you have under consumer protection law where you live.',
        'لا يحدّ أي شيء في هذه السياسة من حقوقك بموجب أنظمة حماية المستهلك في بلدك.')),
  ],
};

export const legalContent: Record<LegalDocId, LegalDoc> = { terms, privacy, 'acceptable-use': acceptableUse, refunds };
