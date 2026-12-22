# خطوات المالك: أسرار GitHub، Turnstile، UptimeRobot، Sentry، نسخ الملفات لـ R2

> ما في ولا قيمة سرية بهالملف. القيم بتنحط بإيدك بس، بالأماكن المكتوبة.
> ملفات GitHub Actions بتشتغل **بس من الفرع الافتراضي (main)**، يعني بعد ما توافق على النشر.

---

## 1) أسرار GitHub (مرة وحدة)

1. افتح https://github.com/aytenfather-hub/vinom-ai
2. **Settings** (فوق، آخر تبويب) ← من القائمة اليسار **Secrets and variables** ← **Actions**.
3. تبويب **Secrets** ← زر **New repository secret**.
4. اكتب الاسم بالضبط، والصق القيمة ← **Add secret**. كرّر لكل سطر من الجدول.

| الاسم | القيمة من وين | لأي شي |
|---|---|---|
| `CRON_SECRET` | **نفس** قيمة `CRON_SECRET` يلي بـ Hostinger (hPanel ← Node.js ← Environment variables) | تذكير التجديد + حذف الحسابات |
| `SUPABASE_DB_URL` | Supabase ← مشروع VINOM ← زر **Connect** ← **Session pooler** ← انسخ الـ URI (منفذ 5432) وحط كلمة سر قاعدة البيانات مكان `[YOUR-PASSWORD]` | النسخة الاحتياطية الليلية |
| `BACKUP_PASSPHRASE` | اعمل كلمة سر طويلة جديدة (30+ حرف) **واحفظ نسخة منها عندك برّا** (مدير كلمات سر). بدونها ما بتنفتح ولا نسخة | تشفير النسخ |
| `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET` | نفس القيم يلي بـ Hostinger | النسخ الاحتياطي + نقل الملفات |
| `R2_BACKUP_BUCKET` (اختياري، أنصح فيه) | bucket جديد **بدون رابط عام**، مثلاً `vinom-backups` (Cloudflare ← R2 ← Create bucket). وخلي التوكن يقدر يكتب فيه | مكان خاص للنسخ |
| `R2_PUBLIC_URL` / `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_SECRET_KEY` | نفس القيم يلي بـ Hostinger | نقل الملفات لـ R2 بس |

تجربة بعد النشر: **Actions** ← **scheduled jobs** ← **Run workflow** ← all. لازم يطلع ✅ وجنبه `HTTP 200`.
- لو طلع `CRON_SECRET in GitHub does not match`، معناها القيمتين مش متطابقتين.

مواعيد التشغيل التلقائي (UTC):
- النسخة الاحتياطية: 02:41 كل ليلة.
- التذكيرات وحذف الحسابات: 04:23 كل يوم.

---

## 2) Cloudflare Turnstile على صفحة التسجيل (مجاني)

ما بيحتاج تغيير DNS، والدومين ما لازم يكون على Cloudflare.

1. ادخل https://dash.cloudflare.com ← من القائمة **Turnstile** (أو Application security ← Turnstile).
2. **Add widget**:
   - Widget name: `VINOM signup`
   - Hostnames: `vinomai.com` و `www.vinomai.com`
   - Widget mode: **Managed**
   - Pre-clearance: **No**
   - ← **Create**.
3. بتطلعلك قيمتين: **Site Key** و **Secret Key**.
4. hPanel ← Node.js ← Environment variables ← أضف:
   - `NEXT_PUBLIC_TURNSTILE_SITE_KEY` = Site Key
   - `TURNSTILE_SECRET_KEY` = Secret Key
5. **Redeploy**: الـ Site Key بيندخل وقت البناء.
6. التجربة: افتح https://vinomai.com/ar/signup. لازم يطلع مربع Cloudflare فوق زر التسجيل.

الحالات:
- قبل ما تحط المفاتيح: ما في مربع، والتسجيل شغال عادي.
- لو Cloudflare نفسه وقع: التسجيل بيمشي، ويضل حد التسجيلات لكل شبكة وجهاز شغال.

---

## 3) UptimeRobot (مجاني، مراقبة كل 5 دقائق)

1. اعمل حساب على https://uptimerobot.com.
2. **+ New monitor**:
   - Type: **HTTP(s)**
   - URL: `https://vinomai.com/api/version`
   - Interval: **5 minutes**
3. Monitor تاني بنفس الطريقة:
   - URL: `https://vinomai.com/ar`
   - Type: **Keyword**، الكلمة `VINOM`، والتنبيه لما الكلمة **مش موجودة**.
4. **Alert contacts**: إيميلك، و Telegram أو تطبيق الموبايل إذا بدك.
5. اختياري: **Status page** عامة بالـ monitors الاتنين.

---

## 4) Sentry (مجاني لحد 5,000 خطأ بالشهر)

1. اعمل حساب على https://sentry.io ← **Create project** ← المنصة **Next.js** ← الاسم `vinom-web`.
2. من **Settings ← Projects ← vinom-web ← Client Keys (DSN)** انسخ الـ DSN. الـ DSN مش سر خطير، بس حطه بـ hPanel مش بالشات.
3. hPanel ← Environment variables:
   - `NEXT_PUBLIC_SENTRY_DSN` = الـ DSN
4. قلّي «جاهز». بضيف كود Sentry على staging بفلترة بيانات شخصية (بدون إيميلات ولا IP)، وبيستنى موافقتك قبل النشر.

---

## 5) نقل الملفات القديمة لـ R2 (بعد ما تحط الأسرار بالخطوة 1)

**Actions** ← **copy files to R2** ← **Run workflow**، وبالترتيب:

1. **site-media + dry-run**: بيعدّ الملفات بس، وما بيكتب شي.
2. **site-media + copy**: بينسخ ملفات الموقع، وبيفتح **كل ملف** من رابط R2 العام ويقارن البصمة (sha256). لازم `"ok": true`.
3. بعد ما ينجح: hPanel ← أضف `NEXT_PUBLIC_SITE_MEDIA_URL` = قيمة `R2_PUBLIC_URL` + `/site-media` ← **Redeploy**.
4. **user-files + copy**: بينسخ ملفات الزباين، وبيتحقق من الحجم والبصمة لكل ملف. ما بيغيّر قاعدة البيانات.
5. **user-files + switch**:
   - بيحفظ طريقة الرجوع (مشفرة) بـ R2 أول.
   - بعدين بيخلي الموقع يقرأ الملفات المتحقق منها من R2.
6. لو صار أي شي: **user-files + rollback** بيرجّع كل شي لـ Supabase، والأصول لسا هناك.

قواعد ثابتة:
- **ولا ملف بينحذف من Supabase** بهالخطوات.
- الحذف بيصير بس بعد تقرير مني وموافقتك.
- اللوقات بتعرض أعداد بس، لأن المستودع عام.

---

## 6) Stripe: إيميل فشل الدفع

Stripe Dashboard ← **Settings** ← **Customer emails** (أو Billing ← Subscriptions and emails) ← فعّل **Failed payments**.

وأضف حدث `invoice.payment_failed` على الـ webhook:
- Developers ← Webhooks ← الـ endpoint ← **Add events**.

الموقع بيسجّل الفشل، وبيعلّم الاشتراك `past_due`، وبيطلع تنبيه بلوحة الأدمن.
