# قائمة الإطلاق — LAUNCH_CHECKLIST

> كل سطر: اتجرّب حقيقياً؟ ✅ نعم · 🟡 آلياً فقط أو جزئي · ❌ لا. التاريخ بتوقيت UTC. الروابط على Staging فقط (`poetic-lemonchiffon-rail-50.hostingersite.com`). vinomai.com **غير مربوط** (بانتظار موافقتك).
>
> «حقيقياً» = طلب فعلي على Staging بقاعدة البيانات الحقيقية والمزوّد الحقيقي (خصم ذرّي + رجوع تلقائي عند الفشل). «آلياً» = جولة Playwright فتحت الصفحة وضغطت أزرارها (`docs/AUDIT.md`) بدون توليد مدفوع.

## 1) المسارات الحقيقية الأساسية

| البند | حقيقي؟ | التاريخ | الرابط | ملاحظة |
|---|---|---|---|---|
| تسجيل حساب + تأكيد الإيميل + 30 ✦ ترحيب | 🟡 | المرحلة 2 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/signup | مبني ومحمي (`signup_guard`)، ما سجّلت حساب جديد الليلة |
| دخول / خروج | ✅ | المرحلة 2 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/login | |
| توليد صورة (سعر في السيرفر، خصم ذرّي) | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/image | 6 موديلات صور اتجرّبت الليلة |
| صورة ← فيديو برابط موقّع (الخلل العاجل) | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/video | Seedance Lite نجح، 15 ✦ |
| الرجوع التلقائي عند الفشل + spend_usd = 0 | ✅ | 2026-12-19 | — | Veo 3.1 Lite رُفض عند الإرسال → رجع الرصيد كامل، الصرف 0 |
| طلبات متوازية حسب concurrency الباقة | 🟡 | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/video | اختبار وحدة + e2e، بدون تجربة مدفوعة متوازية |
| السقف اليومي للمزوّدين ($5) يوقف التوليد | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/admin | وصلناه الليلة ($4.96) → «السعة ممتلئة» 503 |
| `/api/version` يرجّع رقم الـ commit | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/api/version | |
| الدفع (Stripe) | ❌ | — | — | test mode فقط، ما اتجرّب الليلة، `payments.live` مقفول |
| العلامة المائية للمجاني | 🟡 | 2026-12-19 | — | اختبارات وحدة (صورة + فيديو)، `gen.watermark` مقفول |
| تحويل النص لصوت (ElevenLabs Flash) | ✅ | المرحلة 2 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/audio | 82 حرف = 33 كريدت؛ v3 والمؤثرات ما اتجرّبت |

## 2) الموديلات

| الموديل | حقيقي؟ | التاريخ | الرابط | ملاحظة |
|---|---|---|---|---|
| Veo 3.1 | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/veo-3-1 | i2v 4 ث بصوت، 47 ث، 1280×720 — مفتوح |
| Veo 3.1 Fast | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/veo-3-1-fast | i2v 4 ث بصوت، 42 ث — مفتوح |
| Veo 3.1 Lite | ❌ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/veo-3-1-lite | رُفض عند الإرسال (صفحته على Replicate 404، مش عام) — مقفول |
| Kling 4.5 | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/kling-4-5 | i2v 5 ث 480p، 1:42 — مفتوح |
| Omni 1.2 | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/omni-1-2 | t2v 720p 5 ث، 1280×720، 36 ث، $0.525 / 80 ✦ — مفتوح |
| MiniMax H3 | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/minimax-h3 | 768p 5 ث، 768×1344، 2:07، $0.40 / 65 ✦ — مفتوح |
| MiniMax H3 Lite | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/minimax-h3-lite | i2v 5 ث 480p، 26 ث — مفتوح |
| HappyWan | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/happywan | 480p 5 ث بصوت، 480×854، 2:25، $0.25 / 40 ✦ — مفتوح (مسار الصوت ما اتفحص) |
| Wan 3.0 | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/wan-3 | 480p 5 ث، 854×480، 1:00، $0.25 / 40 ✦ — مفتوح |
| Nano Banana 3 | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/nano-banana-3 | i2i، 19 ث — مفتوح |
| FLUX 3.1 | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/flux-3-1 | i2i، 18 ث — مفتوح |
| Kling Image 4.0 | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/kling-image-4 | i2i 2K، 54 ث — مفتوح |
| Ideogram 4.6 | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/ideogram-4-6 | i2i، 19 ث — مفتوح (المقاس صُحّح لـ 2K/4K بعد التجربة) |
| GPT Image 2.6 | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/gpt-image-2-6 | بدون مفتاح OpenAI خاص، 15 ث — مفتوح |
| Kling Lip-Sync | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/video?tab=edit&op=lipsync | مقطع H3 Lite فيه وجه + صوت عربي ← 768×1344، 5.1 ث، 3:27، $0.084 / 18 ✦ — الموديل و`studio.lipsync` مفتوحين |
| Seedance 2.6 (fal) | ⏳ | — | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/seedance-2-6 | مقفول: أقل تجربة $2.44 أكبر من الباقي تحت السقف اليومي العام. مجدولة 00:07 UTC 20 ديسمبر |
| Grok Imagine 1.5 (fal) | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/grok-imagine-1-5 | 480p 5 ث، 400×736، 23 ث، $0.40 / 65 ✦ — مفتوح |
| Grok Imagine 1.5 Lite (fal) | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/grok-imagine-1-5-lite | 480p 5 ث، 400×736، 25 ث، $0.10 / 20 ✦ — مفتوح |
| Muse Video 2 (fal) | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/muse-video-2 | 720p 5 ث، 1280×720، 1:44، $0.40 / 65 ✦ — مفتوح |
| MAGI-2 (fal) | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/magi-2 | 1080p 5 ث، 1920×1080، 1:41، $0.50 / 80 ✦ — مفتوح |
| Seedream 5.5 (fal) | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/seedream-5-5 | 1K، 1584×2816، 26 ث، $0.03 / 5 ✦ — مفتوح (Seedream 4 انخفى تلقائياً) |
| Muse Image 2 (fal) | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/muse-image-2 | 1K، 1552×1552، 21 ث، $0.01 / 2 ✦ — مفتوح |
| Real-ESRGAN (تكبير) | 🟡 | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/real-esrgan | السعر اتحدد من probe ($0.003)، ما اتجرّب الليلة |
| BG Remover | 🟡 | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/bg-remover | السعر اتحدد من probe ($0.00042)، ما اتجرّب الليلة |

## 3) الميزات (flags)

| الميزة | الـ flag | حقيقي؟ | التاريخ | الرابط | ملاحظة |
|---|---|---|---|---|---|
| تلقائي ✨ (Claude Haiku يختار الموديل) | `studio.auto_pick` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/video ← «اختار الموديل» | تجربتين: فيديو بصوت ← Veo 3.1 Fast، بوستر عربي ← Ideogram 4.6. $0.00014 للمرة |
| قارن (2–4 موديلات) | `studio.compare` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/compare | FLUX 3.1 + Nano Banana 3 بنفس الوصف، كل واحد بخصمه. ملاحظة: مع صورة مرجعية المقاس يتبع الصورة |
| صفحة لكل موديل (بيانات حية) | `models.pages` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models | القديم المستبدل مخفي، غير المجرّب «قريباً»، الأمثلة الحقيقية تظهر لما تنشر نتائج |
| إخفاء النسخ القديمة من الاختيار | — | ✅ | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/api/catalog | Veo 3 Fast و Kling 2.5 Turbo مخفيين (السجل باقي في القاعدة) |
| العلامة المائية | `gen.watermark` | 🟡 مقفول | 2026-12-19 | — | اختبارات وحدة |
| المخ: هوية البراند | `brain.brand_kit` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings/brain | self-test: حفظ وقراءة، ومحسّن الوصف استعمل الألوان بدون شعار أو نص، والسجل اتمسح بعد التجربة. RLS: 7 اختبارات |
| المخ: التفضيلات المتعلّمة + «انسَ» | `brain.preferences` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings/brain | اتقرت من 18 نتيجة حقيقية |
| المخ: الخطوة الجاية | `brain.next_step` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app | قواعد فقط، بدون تكلفة |
| المخ: مكتبة الأصول «استعمل في…» | `brain.library` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/assets | فحص متصفح: صورة ← حرّك / عدّل / كبّر / شيل الخلفية، فيديو ← المحرّر. الروابط توصل والملف محمّل |
| مكتبة الخطوط (24 خط OFL مستضافة عندنا) | `fonts.library` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/fonts | 74 ملف woff2 على Staging (`font/woff2`)، والمتصفح حمّل 26 عائلة بدون أخطاء |
| المحتوى الحقيقي بدل الرسومات | `ui.real_media` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/ | 34 صورة + 8 مقاطع من موديلاتنا في `site-media`، متصغّرة لمقاس البطاقة. Lighthouse /ar 87 (قبل 85) |
| الحركة (مغناطيسي + ضوء يتبع الماوس) | `ui.motion` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar | اتأكدت على نسخة Staging: مفتوح = تشتغل، مقفول = ولا شي. بالماوس بس، وتنطفي مع «تقليل الحركة» |
| استوديو الأغاني | `studio.songs` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/songs | أغنية خليجية كاملة: كلمات Haiku ← MiniMax Music 2.6، 60 ث، $0.15 / 23 ✦ |
| استوديو تعديل الفيديو | `studio.video_editor` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/editor | قص، نص بخطوطنا، ترجمة، تصدير MP4 بالصوت في المتصفح، SRT/VTT. دمج وترتيب مقاطع، 9:16/1:1/16:9، موسيقى من المكتبة، حفظ في المكتبة (≤ 6MB). تجربة Chrome كاملة |
| الترجمة العربية التلقائية (ElevenLabs Scribe) | موديل `eleven-scribe` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/editor | «ara»، 3 أسطر صحيحة، $0.0037 / 1 ✦. البراند انسمع «Venum» |
| استوديو هوية البراند v1 | `studio.brand` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/brand | شعار ← ألوان ← خطوط ← نبرة ← دليل هوية. فحص متصفح ✅، Staging يرفض المجهول (401) |
| جدار الفيديوهات خلف الواجهة | `ui.hero_wall` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar | 5 مقاطع حقيقية (30–50KB) + 15 صورة. الجوال صور بس (78KB)، «تقليل الحركة» ثابت. Lighthouse جوال 61 (مقفول 58)، كمبيوتر 86 (مقفول 92) |
| استنساخ الصوت | `audio.clone` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/audio | توليد 222ad681: 22 ✦ / $0.008. يحتاج موافقة صريحة من المستخدم، والصوت المؤقت ينحذف بعد التوليد. لازم تسمعه بنفسك |
| الدبلجة | `audio.dub` | ✅ مفتوح | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/audio | توليد ca15b09c: فيديو 5 ث ← إنجليزي، 12 ✦ / $0.072 (2.76×). فيديو فقط، ≤ دقيقتين. لازم تسمعه بنفسك |
| المخرج AI (Director) | `agent.director` | ✅ مفتوح | 2026-12-20 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/agent | محفوظ بـ Supabase (`agent_conversations`، RLS). Claude Haiku يكتب اللقطات ($0.00035/خطة). 3 لقطات Kling = 165 ✦ من السيرفر. غريب ما يشوف، run لغيرك مرفوض. «شغّل الكل» ما انجرّب (كان رح يكلّف 3 فيديوهات) |
| الكاتب (كابشن + هاشتاقات) | `agent.writer` | ✅ مفتوح | 2026-12-20 | ⋯ على أي نتيجة | عربي وإنجليزي، $0.0001 للكابشن، مجاني للمستخدم، 40/يوم |
| الموجّه (= تلقائي ✨) | `studio.auto_pick` | ✅ مفتوح | 2026-12-20 | زر «تلقائي ✨» بالاستوديو | اختار Kling 4.5 (50 ✦) مع سبب عربي و3 بدائل أرخص. flag `agent.router` ما يقراه كود |
| الذاكرة (هوية + تفضيلات) | `brain.*` | ✅ مفتوح | 2026-12-20 | /ar/app/settings/brain | الهوية تنحفظ وتدخل بالوصف، والتفضيلات من 129 توليد. «مكتبة أوصاف بـ embeddings» (`agent.memory`) ما انبنت |
| المراجع (Reviewer) | `agent.reviewer` | ✅ مفتوح | 2026-12-20 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/image | Claude يفحص كل نتيجة نص→صورة ويعيدها مرة على حساب المنصّة لو فيها عيب واضح. 6 تجارب: مسك يد مشوّهة وكلمة غلط. الفحص ≈ $0.0002 |
| الدعم (Support) | `agent.support` | ✅ مفتوح | 2026-12-20 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/help | يجاوب من مقالات المساعدة، يحوّل الدفع/الحساب للفريق، ونموذج التواصل يكتب تذكرة حقيقية (`support_tickets`). رد الأدمن من الواجهة ما اتجرّب. $0.0001–0.001 للسؤال |
| المشاريع | — | ✅ حقيقي | 2026-12-20 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/projects | إنشاء ← إضافة 3 نتائج ← تفاصيل ← تسمية ← حذف، وغريب ما يشوف. دعوة أعضاء: قريباً |
| التطبيقات (16) | `apps.live` | ✅ مفتوح | 2026-12-20 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/apps | 15 نجحوا حقيقياً (6 ✦ للصور)؛ clay-figure ما نجح ولا مرة بعد |
| الشخصيات (@handle) | `characters.live` | ✅ مفتوح | 2026-12-20 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/characters | @yousef مع Nano Banana / NB3 (6 ✦)؛ المعالج ما انضغط بحساب حقيقي؛ الفيديو قريباً |
| استوديو التسويق: رابط → إعلان | `mstudio.live` | ✅ مفتوح | 2026-12-20 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/marketing/url-to-ad | Ridge: 30 ✦ · $0.18؛ بدون صوت؛ المشاريع والمراجع قريباً |
| إعلان المنتج (خطة → لقطات → تجميع) | `apps.product_ad` | ✅ مفتوح | 2026-12-20 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/apps | فروت بوكس 9:16 16.5 ث ≈ $1.47؛ سعر قديم 409، فشل المزوّد يرجّع الرصيد، حد إعلانين 429. العلامة المائية ما اتجرّبت |
| المخرج الذكي (يقرأ الرسالة ويرد بلهجتك) | `agent.smart_director` | ✅ مفتوح | 2026-12-20 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/agent | الحالات السبع صُنّفت صح |
| صور وفيديوهات العرض v2 (4K/1080/720، AV1 + H.264، AVIF/WebP) | — | ✅ | 2026-12-20 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar | 738 ملف، 0 أخطاء، كل الصفحات العامة بتحمّل v2. تكلفة $14.71 |
| Dark Glass (CSS فقط) | — | ✅ | 2026-12-20 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/pricing | AA ≥ 5.10 فوق الجدار؛ بديل صلب للفاتح وتقليل الحركة والشفافية |
| استوديو الأفلام | — | ❌ قريباً | — | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/film | ما انبنى |
| reframe / stabilize / color / compress | — | ❌ قريباً | — | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/edit | ما في مزوّد رسمي بسعر منشور |

## 4) الصفحات (من جولة `docs/AUDIT.md`)

| الصفحة | حقيقي؟ | التاريخ | الرابط | ملاحظة |
|---|---|---|---|---|
| `/` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar | 16 زر ✅ |
| `/about` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/about | 4 زر ✅ |
| `/acceptable-use` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/acceptable-use | 4 زر ✅ |
| `/admin` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/admin | 3 زر ✅، 2 قريباً · قريباً: 7 days، 90 days · شريط «قريباً» ظاهر على الحي |
| `/admin/audit` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/admin/audit | 4 زر ✅ · شريط «قريباً» ظاهر على الحي |
| `/admin/content` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/admin/content | 7 زر ✅، 1 قريباً · قريباً: Activate New: Arabic Gulf voices in Voxa · محدّد أصلاً: Blog 3 · شريط «قريباً» ظاهر على الحي |
| `/admin/flags` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/admin/flags | 9 زر ✅ |
| `/admin/generations` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/admin/generations | 5 زر ✅ |
| `/admin/models` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/admin/models | 39 زر ✅ |
| `/admin/moderation` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/admin/moderation | 7 زر ✅ · محدّد أصلاً: Queue 6 · شريط «قريباً» ظاهر على الحي |
| `/admin/payments` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/admin/payments | 4 زر ✅ · محدّد أصلاً: Payments 15 · شريط «قريباً» ظاهر على الحي |
| `/admin/plans` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/admin/plans | 4 زر ✅، 3 قريباً · قريباً: Activate RAMADAN30، Activate WELCOME20، Show YEARLY50 in the header · شريط «قريباً» ظاهر على الحي |
| `/admin/presets` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/admin/presets | 5 زر ✅، 16 قريباً · قريباً: Enable Aerial Reveal، Enable Candlelight، Enable Crash Zoom، Enable Desert Gold، Enable Disintegrate، Enable Face Punch، · شريط «قريباً» ظاهر على الحي |
| `/admin/support` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/admin/support | 2 زر ✅، 4 قريباً · قريباً: Closed 1، Open 1، Pending 1، Reopen · محدّد أصلاً: All · شريط «قريباً» ظاهر على الحي |
| `/admin/users` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/admin/users | 5 زر ✅ |
| `/admin/users/u_pro` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/admin/users/u_pro | 11 زر ✅ |
| `/app` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app | 9 زر ✅، 1 تجريبي · pricing/overrides يرجّع {} على الحي · محدّد أصلاً: Image |
| `/app/agent` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/agent | 7 زر ✅، 2 قريباً · قريباً: A 15-second perfume ad set in old Jeddah، A perfume ad in old Jeddah at sunset, go · محدّد أصلاً: New · شريط «قريباً» ظاهر على الحي |
| `/app/apps` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/apps | 13 زر ✅ · محدّد أصلاً: All15 |
| `/app/apps/ramadan-lantern` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/apps/ramadan-lantern | 22 زر ✅ |
| `/app/assets` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/assets | 39 زر ✅ · محدّد أصلاً: All 82 |
| `/app/audio` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/audio | 37 زر ✅ · محدّد أصلاً: Flash v2.5 · fast، All |
| `/app/canvas` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/canvas | 9 زر ✅ · محدّد أصلاً: Canvas |
| `/app/characters` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/characters | 7 زر ✅ |
| `/app/characters/chr_1` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/characters/chr_1 | 11 زر ✅ · شريط «قريباً» ظاهر على الحي |
| `/app/characters/new` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/characters/new | 8 زر ✅ |
| `/app/edit` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/edit | 7 زر ✅ |
| `/app/edit/color` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/edit/color | 25 زر ✅ |
| `/app/edit/compress` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/edit/compress | 20 زر ✅ |
| `/app/edit/inpaint` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/edit/inpaint | 19 زر ✅ |
| `/app/edit/outpaint` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/edit/outpaint | 28 زر ✅ |
| `/app/edit/reframe` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/edit/reframe | 23 زر ✅ |
| `/app/edit/relight` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/edit/relight | 20 زر ✅ |
| `/app/edit/remove-bg` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/edit/remove-bg | 21 زر ✅ |
| `/app/edit/stabilize` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/edit/stabilize | 19 زر ✅ |
| `/app/edit/upscale-image` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/edit/upscale-image | 19 زر ✅ |
| `/app/edit/upscale-video` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/edit/upscale-video | 19 زر ✅ |
| `/app/film` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/film | 9 زر ✅ · شريط «قريباً» ظاهر على الحي |
| `/app/film/prj_2` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/film/prj_2 | 25 زر ✅، 2 قريباً · قريباً: Add scene، Add shot · شريط «قريباً» ظاهر على الحي |
| `/app/history` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/history | 12 زر ✅ |
| `/app/image` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/image | 34 زر ✅ · محدّد أصلاً: None، 1K، 1، History 19 |
| `/app/marketing` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/marketing | 53 زر ✅، 2 قريباً · قريباً: New project، Open as project · شريط «قريباً» ظاهر على الحي |
| `/app/marketing/ad-reference` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/marketing/ad-reference | 8 زر ✅، 1 قريباً، 1 تجريبي · قريباً: Try with a sample · pricing/overrides يرجّع {} على الحي · شريط «قريباً» ظاهر على الحي |
| `/app/marketing/favorites` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/marketing/favorites | 12 زر ✅، 1 تجريبي · pricing/overrides يرجّع {} على الحي · محدّد أصلاً: All · شريط «قريباً» ظاهر على الحي |
| `/app/marketing/generations` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/marketing/generations | 12 زر ✅، 1 تجريبي · pricing/overrides يرجّع {} على الحي · محدّد أصلاً: All · شريط «قريباً» ظاهر على الحي |
| `/app/marketing/projects/prj_1` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/marketing/projects/prj_1 | 18 زر ✅، 7 قريباً · قريباً: Add scene، Arabic voiceover، Longer، New project، Remove scene، Shorter، Show Price tag · محدّد أصلاً: Details · شريط «قريباً» ظاهر على الحي |
| `/app/marketing/url-to-ad` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/marketing/url-to-ad | 8 زر ✅، 1 تجريبي · pricing/overrides يرجّع {} على الحي · شريط «قريباً» ظاهر على الحي |
| `/app/notifications` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/notifications | 9 زر ✅ |
| `/app/projects` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/projects | 10 زر ✅، 3 قريباً · قريباً: Film، General، Marketing · شريط «قريباً» ظاهر على الحي |
| `/app/projects/prj_1` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/projects/prj_1 | 19 زر ✅، 1 قريباً · قريباً: Remove from project · شريط «قريباً» ظاهر على الحي |
| `/app/settings` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings | 11 زر ✅ |
| `/app/settings/account` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings/account | 9 زر ✅، 2 قريباً · قريباً: Connect، Disconnect |
| `/app/settings/api-keys` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings/api-keys | 9 زر ✅ · شريط «قريباً» ظاهر على الحي |
| `/app/settings/appearance` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings/appearance | 11 زر ✅ |
| `/app/settings/billing` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings/billing | 19 زر ✅ · شريط «قريباً» ظاهر على الحي |
| `/app/settings/credits` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings/credits | 17 زر ✅ |
| `/app/settings/defaults` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings/defaults | 27 زر ✅ |
| `/app/settings/language` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings/language | 13 زر ✅ · محدّد أصلاً: EN English English |
| `/app/settings/notifications` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings/notifications | 22 زر ✅ |
| `/app/settings/privacy` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings/privacy | 10 زر ✅، 2 قريباً · قريباً: Download JSON، Email me a full archive · شريط «قريباً» ظاهر على الحي |
| `/app/settings/profile` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings/profile | 9 زر ✅ |
| `/app/settings/referrals` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings/referrals | 10 زر ✅ · شريط «قريباً» ظاهر على الحي |
| `/app/settings/security` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings/security | 11 زر ✅ |
| `/app/settings/team` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/settings/team | 8 زر ✅ · شريط «قريباً» ظاهر على الحي |
| `/app/video` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/app/video | 24 زر ✅ · محدّد أصلاً: 16:9، History 30 |
| `/blog` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/blog | 4 زر ✅ |
| `/blog/video-prompts-that-move` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/blog/video-prompts-that-move | 5 زر ✅ |
| `/changelog` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/changelog | 7 زر ✅ · محدّد أصلاً: All |
| `/contact` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/contact | 6 زر ✅ |
| `/creators` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/creators | 8 زر ✅ |
| `/developers` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/developers | 16 زر ✅ · محدّد أصلاً: cURL |
| `/enterprise` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/enterprise | 7 زر ✅ |
| `/explore` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/explore | 7 زر ✅ · محدّد أصلاً: All، Latest |
| `/explore/gen_u_pro_0` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/explore/gen_u_pro_0 | 7 زر ✅ |
| `/forgot-password` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/forgot-password | 3 زر ✅ |
| `/help` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/help | 5 زر ✅ |
| `/help/create-your-first-image` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/help/create-your-first-image | 6 زر ✅ |
| `/login` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/login | 8 زر ✅ · محدّد أصلاً: Image |
| `/models` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models | 7 زر ✅ · محدّد أصلاً: All · شريط «قريباً» ظاهر على الحي |
| `/models/seedance-1-lite` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/models/seedance-1-lite | 4 زر ✅ |
| `/onboarding` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/onboarding | 12 زر ✅ |
| `/presets` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/presets | 57 زر ✅ · محدّد أصلاً: All 354، All، Popular |
| `/pricing` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/pricing | 12 زر ✅ |
| `/privacy` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/privacy | 4 زر ✅ |
| `/referral` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/referral | 4 زر ✅ |
| `/refunds` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/refunds | 4 زر ✅ |
| `/reset-password` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/reset-password | 2 زر ✅ |
| `/s/:token` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/s/:token | 2 زر ✅ |
| `/signup` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/signup | 5 زر ✅ · محدّد أصلاً: Image |
| `/terms` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/terms | 4 زر ✅ |
| `/tools` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/tools | 4 زر ✅ |
| `/tools/audio` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/tools/audio | 4 زر ✅ |
| `/tools/edit` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/tools/edit | 4 زر ✅ |
| `/tools/image` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/tools/image | 4 زر ✅ |
| `/tools/video` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/tools/video | 4 زر ✅ |
| `/u/layla.creates` | 🟡 جزئي (فيها «قريباً») | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/u/layla.creates | 5 زر ✅، 3 تجريبي · pricing/overrides يرجّع {} على الحي · محدّد أصلاً: Published 9 |
| `/verify-email` | 🟡 آلياً | 2026-12-19 | https://poetic-lemonchiffon-rail-50.hostingersite.com/ar/verify-email | 2 زر ✅ |
