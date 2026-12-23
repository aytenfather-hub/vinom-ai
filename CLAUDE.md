@AGENTS.md

# VINOM: project rules

## معيار الجودة

VINOM شركة عالمية. المقياس: Higgsfield وRunway وCanva وPika وKrea. أي حاجة تنزل لازم تكون مثلهم أو أحسن:
1) كاملة: ما في "قريباً" ولا زر ميت ولا نص ناقص. كل الحالات متعامل معاها: فاضي، تحميل، خطأ، بطء، نت مقطوع، رصيد ما كافي، ملف كبير، ملف غلط، الجلسة انتهت، المزوّد واقع.
2) ذكية: الزبون ما محترف. المنصة تفهم وتسأل وتقترح وتصلّح الوصف، وتشرح بالعربي البسيط.
3) صحيحة: أي سعر أو رقم أو شعار أو كتابة صاح 100%. الشعارات والكتابة الحقيقية تتركّب بالكود، ما يولّدها الموديل. فحص تلقائي للنتايج قبل ما توصل الزبون.
4) صادقة: ما في ولا وعد كاذب في أي مكان (الباقات، والمقارنة، والرئيسية، والأسئلة الشائعة، والإيميلات، وllms.txt، والـ SEO). الأمثلة والفيديوهات نتايج حقيقية من المنصة.
5) جميلة: هوية VINOM في كل صفحة، ومسافات وخطوط وحركة مدروسة، والعربي من اليمين صحيح (الخط، والأرقام، والاتجاه، وعلامات الترقيم)، والجوال قبل الكمبيوتر.
6) سريعة: Lighthouse أداء 90+ على الجوال، وصور وفيديو مضغوطة، وتحميل تدريجي.
7) آمنة: RLS، والأسرار برا الكود، وفحص المحتوى، وحدود ضد الاستغلال، وسجل لكل عملية فيها رصيد.
8) سهلة للكل: تباين AA، وأزرار 44px، وكيبورد كامل، وقارئ شاشة، وprefers-reduced-motion.
9) مجرّبة: اختبارات، وتجربة حقيقية في المتصفح بالعربي والإنجليزي، وجوال وكمبيوتر، ولقطات. أي حاجة ما اتجرّبت على الحي، قولها بوضوح.
10) قبل "خلصت": "لو مدير منتج في Higgsfield شاف دي، بيقبلها؟" لو لا، كمّل.

القواعد زي ما هي: ما تحذف أي حاجة، وكل تغيير إضافي، ونقطة رجوع قبل كل مرحلة، ومفتاح لكل ميزة، وstaging أول، وpayments.live مقفول، وما أسرار في المحادثة.

## Fixed working rules

- **Nothing is deleted.** Every change is additive. A feature that is not ready is hidden behind a switch in `feature_flags` (never removed), and comes back by turning its switch on.
- **A rollback point before every phase:** push the current commit as the branch `rollback/before-<phase>` (tag pushes are refused).
- **A switch for every feature** in `feature_flags`. Staging first (`rebuild-v2`), then the live site (`main`) only with the owner's approval. Pre-approved fixes are the exception.
- **`payments.live` stays off** until the owner turns it on.
- **No secrets** in the chat, the code or the logs. Keys live only in GitHub Secrets, Hostinger environment variables or Supabase Secrets. `.env.example` holds variable names only.
- **Cost is computed on the server only** (`quote()` in `config/pricing.ts`). The deduction is atomic, and credits are refunded automatically on failure.
- **Cheapest first.** Ask the owner before any paid service.
- **Every migration is additive.** RLS on every table, an ownership check in every API route, rate limits, magic-byte checks on uploads, signed URLs.
- **Supabase:** the VINOM project only. Other projects in the same account are real businesses: never run anything on them.
- **No new free credits** beyond the existing ones (10 a day + the one-time welcome gift), except contest and referral rewards with an admin cap.
- Never say "works" about something that was not really tested.

## After every deploy (mandatory)

In December 2026 the Hostinger CDN served `/` for 30 days from the site vinomai.com pointed at before (an old Vite HTML whose files were gone): visitors saw a blank page. So after every push to `main`, once `https://vinomai.com/api/version` shows the new commit:

1. **Clear the CDN cache:** Hostinger API `hosting_cache_clear` with `domain: poetic-lemonchiffon-rail-50.hostingersite.com` (vinomai.com is its parked domain), or hPanel → Website → Cache Manager → Clear all.
2. **Run the live check:** `npm run check:live` (`scripts/check-live.mjs`): every sitemap page plus `/`, `/en`, `/ar`, pricing, login, signup and app, in both languages, and every JS/CSS file they load. It must end with `✓ no problems`. It fails on: a redirect the CDN can store, HTML kept longer than 5 minutes, HTML from another build (`x-vinom-build`), an old site's HTML, or a file that is not 200.
3. If anything fails: clear the cache again and recheck. If it still fails, roll back to the rollback point and tell the owner.

Rules that keep it from coming back (tested in `tests/unit/live-check.test.ts`): HTML is `s-maxage` ≤ 300 with ≤ 60 s `stale-while-revalidate`; redirects are `no-store` with `Vary: Accept-Language, Cookie`; every page carries `x-vinom-build`; the service worker never keeps a page without it; and `lib/chunk-guard.ts` reloads the page once past the CDN when a JS/CSS file fails, then shows a message (never a blank page).
