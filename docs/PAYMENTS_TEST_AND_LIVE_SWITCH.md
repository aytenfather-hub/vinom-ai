# تجربة الدفع (وضع الاختبار) + قائمة التحويل للحي

> ما في أي مفتاح هنا. كل القيم بتنحط في hPanel ← Node.js ← Environment variables، أو في Stripe Dashboard.
> طول ما `payments.live` مطفي، بس **حساب أدمن** بيقدر يفتح الدفع (وضع الاختبار). الزبون العادي بيشوف «قريباً».

## أ) تجربة الاشتراك بحساب أدمن (Stripe في وضع Test)

1. افتح vinomai.com ← سجّل دخول بحساب المالك أو أي حساب أدمن.
   - حساب المالك «داخلي» وما بيقدر يشترك. استعمل حساب أدمن تاني، أو اعمل حساب تجريبي وخليه أدمن مؤقتاً من لوحة الأدمن، ورجّعه بعد التجربة.
2. Pricing ← Basic شهري ← Checkout ← بطاقة `4242 4242 4242 4242`، أي تاريخ بالمستقبل، وأي CVC.
3. المتوقع:
   - رجوع للموقع.
   - Settings ← Billing بتبيّن Basic، والرصيد زاد قد رصيد الباقة.
   - في Stripe ← Events: `checkout.session.completed` و`invoice.paid` وصلوا 200 لـ `/api/billing/webhook`.
   - فاتورة VINOM بتظهر بـ Billing، والإيميل بيوصل.
4. **التجديد (Test Clock):**
   - Stripe ← Billing ← Test clocks ← اعمل ساعة جديدة، واعمل زبون واشتراك عليها من الداشبورد.
   - أو أسهل: Subscriptions ← الاشتراك ← «Advance time» لو موجود.
   - قدّم الوقت شهر. المتوقع: `invoice.paid` جديد، ورصيد الشهر الجديد بيتضاف مرة وحدة بس.
5. **الإلغاء:**
   - Settings ← Billing ← «Cancel plan».
   - المتوقع: «فعّال لحد {التاريخ}»، والباقة بتضل لآخر الفترة. بعدها `customer.subscription.deleted` بيرجّعها Free.
   - زر «Resume» بيلغي الإلغاء.
   - (ما في Customer Portal بالموقع. الإلغاء من زر الموقع بس.)
6. **ترقية/تنزيل:**
   - غير مدعوم حالياً. لو جرّبت تشترك وعندك باقة، بتطلع رسالة واضحة:
     «You already have a plan. Cancel it first or contact support to change it.»
7. **فشل التجديد:**
   - اعمل اشتراك ببطاقة `4000 0000 0000 0341`. البطاقة بتنضاف وبتنجح أول مرة، والتجديد بيفشل.
   - قدّم Test Clock شهر.
   - المتوقع بالموقع: الحالة `past_due` (الرصيد الشهري ما بيتضاف).
   - **إيميل للزبون:** فعّل في Stripe ← Settings ← Customer emails ← "Failed payments". الموقع يسجّل `invoice.payment_failed`، يعلّم الاشتراك past_due، ويطلع تنبيه للأدمن.
     - فعّل من Stripe ← Settings ← Billing ← Customer emails ← «Failed payments» (مجاني، Stripe بيبعتها).
     - أو بنربطها بالكود (إصلاح صغير، بعد موافقتك).

## ب) قائمة التحويل للحي (للكتابة بس — ما تتنفذ قبل موافقتك)

1. Stripe:
   - فعّل الحساب Live (بيانات الشركة Rival Shop Ltd، والحساب البنكي).
   - Managed Payments مفعّل في Live.
2. Stripe ← Developers ← Webhooks (Live):
   - Endpoint جديد `https://vinomai.com/api/billing/webhook`.
   - الأحداث: `checkout.session.completed`، `checkout.session.async_payment_succeeded`، `checkout.session.async_payment_failed`، `checkout.session.expired`، `invoice.paid`، `invoice.payment_failed`، `customer.subscription.created`، `customer.subscription.updated`، `customer.subscription.deleted`، `charge.refunded`، `charge.dispute.created`، `charge.dispute.closed`.
3. hPanel ← Environment variables (إنت بنفسك):
   - `STRIPE_SECRET_KEY` = sk_live_…
   - `STRIPE_WEBHOOK_SECRET` = whsec_… (تبع الـ endpoint الحي)
   - `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` = pk_live_…
   - `APP_ENV=production`
   - بعدها Redeploy (المتغير `NEXT_PUBLIC_*` بيحتاج build جديد).
4. Stripe ← Customer emails: فعّل إيصالات الدفع وفشل الدفع.
5. لوحة الأدمن ← Readiness: كل البنود خضرا (مفتاح live، webhook، أسعار).
6. تجربة حقيقية بمبلغ صغير (Top-up $5) بحسابك، ثم Refund من Stripe ← تأكد إنو `charge.refunded` سجّل إشعار دائن.
7. بس بعدها: لوحة الأدمن ← Flags ← `payments.live` = ON.
8. الرجوع عند أي مشكلة: `payments.live` = OFF فوراً (بدون نشر). الزباين بيرجعوا يشوفوا «قريباً».

## المفتاح المقيّد (Restricted key) للحي

Stripe ← Developers ← API keys ← **Create restricted key** ← «Building your own integration». هذي كل الصلاحيات اللي يحتاجها الكود (مأخوذة من كل نداء لـ Stripe في الكود)، والباقي **None**:

| المورد | الصلاحية | ليه |
|---|---|---|
| Checkout Sessions | **Write** | فتح صفحة الدفع، وإلغاء جلسة الفحص |
| Customers | **Read** | التأكد إن الزبون المحفوظ موجود في الوضع الحالي |
| Subscriptions | **Write** | قراءة الاشتراك، الإلغاء آخر الفترة، والإنهاء عند حذف الحساب |
| Invoices | **Read** | دفعات الفاتورة (`invoice_payments`) لإيصال الاشتراك |
| PaymentIntents | **Read** | ربط الدفعة بالطلب |
| Charges | **Read** | الإيصال وبيانات الكرت (`latest_charge`) |
| Refunds | **Read** | إشعار الدائن عند الاسترجاع |
| Webhook Endpoints | **Read** | فحص التشغيل (يتأكد إن الـ webhook والأحداث مضبوطة) |

لو نقصت صلاحية: سطر `[stripe-selftest]` في اللوقات وصفحة Readiness في الأدمن بيوضحوا، والـ webhook بيرجّع خطأ فـ Stripe بيعيد المحاولة (ما في دفعة بتضيع).

## ج) حالة قائمة فتح الدفع — 24 ديسمبر 2026 (قراءة فقط، ما اتعدّل شي في الدفع)

**هل باقي مانع في الكود قبل فتح `payments.live`؟ لا.** الباقي قرارات وإعدادات في لوحة Stripe، يعملها المالك بنفسه.

| البند | الحالة | الدليل |
|---|---|---|
| النسخة الاحتياطية الليلية لقاعدة البيانات | ✅ | تشتغل من الموقع نفسه كل ليلة. 24 ديسمبر 04:11 UTC: 5,176 صف، مشفّرة في R2، واختبار الاسترجاع نجح (2.4 ث). |
| اتصال Stripe الحي | ✅ | سطر `[stripe-selftest]` في سجل السيرفر بعد كل تشغيل: `mode=live`، مفتاح restricted مقبول، webhook على vinomai.com `enabled`، API `2025-08-27.basil`. |
| أول دفعة حقيقية | ✅ | 23 ديسمبر، باقة أساسي 9$ (حساب المختبِر): فاتورة VIN-2026-000001، و300 ✦ مرة واحدة. |
| نصوص الباقات الصادقة (الترقية، الرصيد الشهري، المقاعد، الدعم بأولوية، «مجاني») | ✅ | اتصلّحت ونُشرت بعد موافقتك (commit `b7ac905`). |
| الوظائف اليومية (تذكير التجديد، الرصيد الشهري للباقات السنوية) | ✅ | تشتغل من الموقع بدل GitHub Actions الواقف (`ops.daily_billing_reminders`). |
| حذف الحسابات اليومي | ✅ | من الموقع، 24 ديسمبر: حذف حسابين مستحقين، وما لمس غيرهم. نسخة قاعدة البيانات القديمة موقوفة (بدون حذف). |
| إيميل فشل الدفع للزبون | ⏳ إعداد في Stripe | Stripe ← Settings ← Billing ← Customer emails ← «Failed payments» و«Successful payments». مجاني. |
| اسم البائع الرسمي في الأسئلة الشائعة | ⏳ مراجعة منك | قارن «Link / Lemon Squeezy LLC» بالاسم في لوحة Stripe (Managed Payments). |
| اشتراك المختبِر الحقيقي | ⏳ قرار منك | يتجدد تلقائياً 9$ يوم 23 يناير 2027. لو كان تجربة، ألغِه. |
| صفحة Readiness في الأدمن | ⏳ نظرة منك | تحتاج دخول بحساب أدمن. تأكد إن قائمة أحداث الـ webhook كلها خضرا قبل الفتح. |
| تجربة 5$ + استرداد (الخطوة 6 فوق) | ⏳ منك | بحسابك، قبل تشغيل المفتاح. |

الفتح: لوحة الأدمن ← Flags ← `payments.live` = ON. الرجوع: OFF فوراً، بدون نشر.
