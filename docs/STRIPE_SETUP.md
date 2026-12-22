# إعداد Stripe لفينوم — قبل الإطلاق

آخر تحديث: 2026-12-22. الحساب: VINOM AI، المملكة المتحدة، **Managed Payments** (Stripe هو البائع القانوني ومسؤول عن الضريبة).
كل شي هنا يتعمل **في الوضع التجريبي (Sandbox) أولاً**، وبعدين يتكرر نفسه في الحساب الحقيقي يوم الإطلاق.
ما في أي مفتاح أو سر في هذا الملف. المفاتيح بتنحط في hPanel ← Node.js ← Environment variables بس.

> ✱ = اتأكد من الخيار في اللوحة نفسها. صفحات توثيق Stripe ما كانت مفتوحة من بيئتي، فهذه البنود من البحث ومن الكود، مش من قراءة الصفحة كاملة.

---

## 1) الـ Webhook (لازم)

**الرابط:** `https://<الموقع>/api/billing/webhook`
- الـ staging: `https://open-deepskyblue-dolphin-04.hostingersite.com/api/billing/webhook`
- الحي (لاحقاً): `https://vinomai.com/api/billing/webhook`، وهي **نقطة استقبال منفصلة بسرّ منفصل**.

**نسخة الـ API:** `2025-08-27.basil` (اللي اخترتها) **مناسبة**. الكود بيبعت طلباته بـ `2025-03-31.basil`، ونفس عائلة basil بنفس شكل البيانات اللي الكود بيقراه. **ما تختار نسخة clover أو أحدث** لنقطة الاستقبال.

**الأحداث: الموجودة عندك (3):**
- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`

**ضيف هذه بالضبط (8):**

| الحدث | ليش | لازم؟ |
|---|---|---|
| `invoice.paid` | رصيد الاشتراك كل شهر وفاتورته. بدونه الاشتراك بيندفع وما بينضاف له رصيد | **لازم** |
| `customer.subscription.updated` | تغيير الخطة، وإلغاء آخر المدة، والتجديد | **لازم** |
| `customer.subscription.deleted` | نهاية الاشتراك، فيرجع الحساب للخطة المجانية | **لازم** |
| `charge.refunded` | إشعار دائن (credit note) وسحب رصيد المبلغ المسترد (سياسة الاسترداد 8.2) | **لازم** |
| `customer.subscription.created` | ربط الاشتراك بالحساب فوراً | يُنصح |
| `checkout.session.expired` | يقفل الطلب المتروك (expired) | يُنصح |
| `charge.dispute.created` | تنبيه أحمر للأدمن بالنزاع | يُنصح |
| `charge.dispute.closed` | نتيجة النزاع، ولو خسرناه بينسحب الرصيد | يُنصح |

بعد الإضافة، صفحة **الأدمن ← جاهزية الدفع** بتسأل Stripe بنفسها، وبتعرض النسخة والأحداث الناقصة، وكل البنود بتصير خضراء.
وسجل السيرفر بيكتب سطر `[stripe-selftest] OK …` عند كل تشغيل.

## 2) صلاحيات المفتاح المحدود (Restricted key)

الكود بيستعمل هذه الطلبات بس:

| المورد في Stripe | الصلاحية | ليش |
|---|---|---|
| Checkout Sessions | **Write** | فتح صفحة الدفع |
| Customers | **Write** ✱ | `customer_creation=always` وربط العميل |
| Payment Intents | Read | الإيصال ورقم العملية بعد الدفع |
| Subscriptions | **Write** | «إلغاء آخر المدة» من صفحة الفوترة، وإلغاء الاشتراك عند حذف الحساب |
| Invoices (ومعها Invoice Payments) | Read | ربط دفعة الاشتراك بفاتورتها (basil) |
| Refunds | Read | قراءة الاستردادات لإصدار الإشعار الدائن |
| Webhook Endpoints | Read | فحص «جاهزية الدفع» (النسخة والأحداث). اختياري: من دونه بيظهر البند أصفر |
| Products / Prices | **None** | الأسعار بتنبعت مع الطلب (price_data)، ما في منتجات محفوظة |

**الاسترداد نفسه** بتعمله من لوحة Stripe، مش من الموقع. فما في داعي لـ Refunds: Write.
مفتاحك الحالي (Full access ما عدا العمليات الحساسة) **بيغطي كل هذا**.

## 3) الهوية والعلامة التجارية

| الإعداد | المكان | القيمة المقترحة |
|---|---|---|
| الاسم العام (Public business name) | Settings ← Business ← Public details | `VINOM AI` |
| الأيقونة (Icon) | Settings ← Branding | الشعار المربّع على خلفية داكنة، 512×512 PNG، والحرف V بالبرتقالي |
| الشعار (Logo) | Settings ← Branding | الشعار الأفقي `VINOM AI`، PNG بخلفية شفافة |
| لون العلامة (Brand color) | Settings ← Branding | `#FF4F1F` (برتقالي فينوم) |
| لون الأزرار (Accent) | Settings ← Branding | `#FF4F1F`، والنص أبيض |
| الخلفية (صفحة الدفع) | Settings ← Branding ← Checkout | داكن `#0B0B0F` ✱ |
| الخط / الشكل | Settings ← Branding | زوايا مدوّرة، والخط الافتراضي |
| الموقع | Public details | `https://vinomai.com` |
| إيميل الدعم | Public details | `info@vinomai.com` (هو الصندوق الوحيد اللي بيستقبل حالياً؛ support@ بيرجع) |
| هاتف الدعم | Public details | رقم الشركة البريطاني، أو اتركه فاضي لو مش متاح ✱ |
| رابط الشروط | Public details | `https://vinomai.com/en/legal/terms` |
| رابط الخصوصية | Public details | `https://vinomai.com/en/legal/privacy` |
| رابط الاسترداد | Public details / Checkout | `https://vinomai.com/en/legal/refunds` |

## 4) الاسم في كشف البطاقة (Statement descriptor)

- مع Managed Payments بيظهر في كشف الحساب: **`LINK.COM* <الاسم>`** (Stripe/Link هو البائع).
- الاسم المقترح: **`VINOM AI`**، والقصير (Shortened descriptor) **`VINOM`**.
- القاعدة: 5 إلى 22 حرف لاتيني، من دون `< > \ ' " *`، ولازم يشبه اسم الموقع، عشان العميل يعرف الدفعة وما يفتح نزاع.
- المكان: Settings ← Business ← Public details ← Statement descriptor ✱

## 5) إيصالات الإيميل

- مع Managed Payments **الإيصالات والفواتير بتنبعت من Link**، وإعدادات Receipts في لوحتك **ما بتأثر عليها**.
- فينوم بيبعت كمان **«سجل الطلب» برقم TEST-VIN / VIN** (PDF + QR) من `EMAIL_FROM`. هذا محتاج `RESEND_API_KEY` و`EMAIL_FROM` على الموقع.
- المقترح: خلّي إيصال Stripe مفعّل (هو الإيصال الضريبي الرسمي)، وسجل فينوم إضافي للعميل.

## 6) إدارة الاشتراك والإلغاء

- **داخل فينوم:** الإعدادات ← الفوترة (`/app/settings/billing`) ← «إلغاء آخر المدة». شغال من الكود (`cancel_at_period_end`).
- **من Link:** عملاء Managed Payments بيديروا اشتراكاتهم من حسابهم في Link.
- **بوابة العملاء (Customer Portal):** اختيارية. لو فعّلتها (Settings ← Billing ← Customer portal):
  - الإلغاء: **آخر مدة الفوترة** (At end of billing period)، مش فوري؛
  - سبب الإلغاء: **مفعّل** (استبيان قصير)؛
  - تحديث وسيلة الدفع: مفعّل؛
  - سجل الفواتير: مفعّل؛
  - تغيير الخطة: **مقفول** حالياً (التغيير من داخل فينوم)؛
  - الرابط الافتراضي للرجوع: `https://vinomai.com/en/app/settings/billing`.

## 7) النزاعات والاسترداد

- مع Managed Payments **Stripe بيرد على النزاعات بنفسه** (ممكن يقبلها لو شاف إن فرصة الربح قليلة). في رسوم على كل نزاع.
- فينوم بيسجّل لكل طلب: نص الموافقة، والـ IP والمتصفح، ونسخة الشروط، وأول استعمال للرصيد (PDF أدلة من الأدمن). هذا بيساعد لو احتاج Stripe أدلة منك.
- الاسترداد: من لوحة Stripe ← Payments ← Refund. فينوم بيصدر الإشعار الدائن ويسحب الرصيد تلقائياً (جزئي بنسبة المبلغ).

## 8) الأمان والفريق

| الإعداد | القيمة |
|---|---|
| التحقق بخطوتين (2FA) | **إلزامي** لكل أعضاء الفريق (مفتاح أمان أو تطبيق، مش SMS) |
| الأدوار | أنت: Administrator. المحاسب: **Analyst** أو View only. الدعم: Support specialist |
| مفاتيح API | مفتاح محدود واحد لكل موقع (staging / حي)، وما في مفتاح سري كامل على أي سيرفر |
| Radar | الإعدادات الافتراضية، ومع Managed Payments Stripe بيدير الاحتيال ✱ |
| 3D Secure | الافتراضي (Stripe بيطلبه لما يلزم، وإلزامي في بريطانيا وأوروبا SCA) |

## 9) التنبيهات (Settings ← Team and security ← Notifications / Communication preferences)

فعّل الإيميل لهذه:
- النزاعات (Disputes)، فوراً؛
- فشل الـ Webhook (Webhook failures)، لأنه لو فشل ما بينضاف الرصيد؛
- التحويلات للبنك (Payouts)، الفاشلة خصوصاً؛
- الدفعات الكبيرة أو الغريبة (اختياري)؛
- ملخص يومي بالمدفوعات (اختياري).

كمان فينوم نفسه بيبعت للأدمن تنبيه «نزاع جديد» في **الأدمن ← التنبيهات** وبالإيميل (cron التنبيهات).

## 10) الضريبة والأسعار

- الأسعار في فينوم **شاملة الضريبة** (`tax_behavior=inclusive`)، ورمز المنتج `txcd_10105001` (وباقة Business `txcd_10105002`)، و`managed_payments[enabled]=true`. كلها مثبتة باختبارات.
- ما في `automatic_tax` (Managed Payments بيحسبها بنفسه).
- العملة الأساسية: USD. اتأكد إنها مفعّلة في الحساب ✱

## 11) يوم الإطلاق (بالترتيب)

1. فعّل الحساب الحقيقي باسم RIVAL SHOP LTD والبيانات البنكية.
2. كرّر البنود 1 و3 و4 و8 و9 في الوضع الحقيقي.
3. ضيف في hPanel للموقع الحي: `STRIPE_SECRET_KEY` (مفتاح محدود live) و`STRIPE_WEBHOOK_SECRET` (سر نقطة استقبال vinomai.com) و`APP_ENV=production`، وبعدين أعد النشر.
4. افتح «جاهزية الدفع» في الأدمن: لازم كلها خضراء.
5. بعدين بس: الأدمن ← المزايا ← `payments.live` = ON.
6. اشترِ باقة صغيرة ببطاقتك واعمل استرداد، وتأكد من الإيصال والإشعار الدائن وسحب الرصيد.
