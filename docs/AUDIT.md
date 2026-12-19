# تدقيق الأزرار والصفحات — الجزء 1

جولة آلية (Playwright) على كل صفحة في /ar و/en والتطبيق والأدمن: فتح الصفحة، وتسجيل طلبات الـ API، والضغط على حتى 60 زر ظاهر في كل صفحة. بعدها جولة ثانية تحاكي الموقع الحي (كل مسار لسه ما صار حقيقي يرجّع «قريباً») مع لقطة شاشة لكل صفحة.

**الرموز:** ✅ يعمل حقيقياً (أو تأثير واجهة فقط) · ⏳ «قريباً» (المسار لسه مش حقيقي على الموقع الحي، ويظهر شريط «قريباً» أنيق بدل خطأ) · 🟡 تجريبي (يرجّع فاضي على الموقع الحي، بدون بيانات وهمية) · ❌ معطّل.

**النتيجة:** 97 صفحة، 1271 زر تمت تجربته. ❌ حقيقي: **0** — كل الـ 32 زر اللي ما عمل شيء هي الخيار المحدّد أصلاً (مثل «الكل»، «16:9»، «1K»، التبويب الحالي)، والضغط عليها بدون تأثير مقصود. أخطاء JavaScript: **0**.

| الصفحة | ✅ | ⏳ قريباً | 🟡 | ملاحظات |
|---|---|---|---|---|
| `/` | 16 |  |  |  |
| `/about` | 4 |  |  |  |
| `/acceptable-use` | 4 |  |  |  |
| `/admin` | 3 | 2 |  | قريباً: 7 days، 90 days · شريط «قريباً» ظاهر على الحي |
| `/admin/audit` | 4 |  |  | شريط «قريباً» ظاهر على الحي |
| `/admin/content` | 7 | 1 |  | قريباً: Activate New: Arabic Gulf voices in Voxa · محدّد أصلاً: Blog 3 · شريط «قريباً» ظاهر على الحي |
| `/admin/flags` | 9 |  |  |  |
| `/admin/generations` | 5 |  |  |  |
| `/admin/models` | 39 |  |  |  |
| `/admin/moderation` | 7 |  |  | محدّد أصلاً: Queue 6 · شريط «قريباً» ظاهر على الحي |
| `/admin/payments` | 4 |  |  | محدّد أصلاً: Payments 15 · شريط «قريباً» ظاهر على الحي |
| `/admin/plans` | 4 | 3 |  | قريباً: Activate RAMADAN30، Activate WELCOME20، Show YEARLY50 in the header · شريط «قريباً» ظاهر على الحي |
| `/admin/presets` | 5 | 16 |  | قريباً: Enable Aerial Reveal، Enable Candlelight، Enable Crash Zoom، Enable Desert Gold، Enable Disintegrate، Enable Face Punch، · شريط «قريباً» ظاهر على الحي |
| `/admin/support` | 2 | 4 |  | قريباً: Closed 1، Open 1، Pending 1، Reopen · محدّد أصلاً: All · شريط «قريباً» ظاهر على الحي |
| `/admin/users` | 5 |  |  |  |
| `/admin/users/u_pro` | 11 |  |  |  |
| `/app` | 9 |  | 1 | pricing/overrides يرجّع {} على الحي · محدّد أصلاً: Image |
| `/app/agent` | 7 | 2 |  | قريباً: A 15-second perfume ad set in old Jeddah، A perfume ad in old Jeddah at sunset, go · محدّد أصلاً: New · شريط «قريباً» ظاهر على الحي |
| `/app/apps` | 13 |  |  | محدّد أصلاً: All15 |
| `/app/apps/ramadan-lantern` | 22 |  |  |  |
| `/app/assets` | 39 |  |  | محدّد أصلاً: All 82 |
| `/app/audio` | 37 |  |  | محدّد أصلاً: Flash v2.5 · fast، All |
| `/app/canvas` | 9 |  |  | محدّد أصلاً: Canvas |
| `/app/characters` | 7 |  |  |  |
| `/app/characters/chr_1` | 11 |  |  | شريط «قريباً» ظاهر على الحي |
| `/app/characters/new` | 8 |  |  |  |
| `/app/edit` | 7 |  |  |  |
| `/app/edit/color` | 25 |  |  |  |
| `/app/edit/compress` | 20 |  |  |  |
| `/app/edit/inpaint` | 19 |  |  |  |
| `/app/edit/outpaint` | 28 |  |  |  |
| `/app/edit/reframe` | 23 |  |  |  |
| `/app/edit/relight` | 20 |  |  |  |
| `/app/edit/remove-bg` | 21 |  |  |  |
| `/app/edit/stabilize` | 19 |  |  |  |
| `/app/edit/upscale-image` | 19 |  |  |  |
| `/app/edit/upscale-video` | 19 |  |  |  |
| `/app/film` | 9 |  |  | شريط «قريباً» ظاهر على الحي |
| `/app/film/prj_2` | 25 | 2 |  | قريباً: Add scene، Add shot · شريط «قريباً» ظاهر على الحي |
| `/app/history` | 12 |  |  |  |
| `/app/image` | 34 |  |  | محدّد أصلاً: None، 1K، 1، History 19 |
| `/app/marketing` | 53 | 2 |  | قريباً: New project، Open as project · شريط «قريباً» ظاهر على الحي |
| `/app/marketing/ad-reference` | 8 | 1 | 1 | قريباً: Try with a sample · pricing/overrides يرجّع {} على الحي · شريط «قريباً» ظاهر على الحي |
| `/app/marketing/favorites` | 12 |  | 1 | pricing/overrides يرجّع {} على الحي · محدّد أصلاً: All · شريط «قريباً» ظاهر على الحي |
| `/app/marketing/generations` | 12 |  | 1 | pricing/overrides يرجّع {} على الحي · محدّد أصلاً: All · شريط «قريباً» ظاهر على الحي |
| `/app/marketing/projects/prj_1` | 18 | 7 |  | قريباً: Add scene، Arabic voiceover، Longer، New project، Remove scene، Shorter، Show Price tag · محدّد أصلاً: Details · شريط «قريباً» ظاهر على الحي |
| `/app/marketing/url-to-ad` | 8 |  | 1 | pricing/overrides يرجّع {} على الحي · شريط «قريباً» ظاهر على الحي |
| `/app/notifications` | 9 |  |  |  |
| `/app/projects` | 10 | 3 |  | قريباً: Film، General، Marketing · شريط «قريباً» ظاهر على الحي |
| `/app/projects/prj_1` | 19 | 1 |  | قريباً: Remove from project · شريط «قريباً» ظاهر على الحي |
| `/app/settings` | 11 |  |  |  |
| `/app/settings/account` | 9 | 2 |  | قريباً: Connect، Disconnect |
| `/app/settings/api-keys` | 9 |  |  | شريط «قريباً» ظاهر على الحي |
| `/app/settings/appearance` | 11 |  |  |  |
| `/app/settings/billing` | 19 |  |  | شريط «قريباً» ظاهر على الحي |
| `/app/settings/credits` | 17 |  |  |  |
| `/app/settings/defaults` | 27 |  |  |  |
| `/app/settings/language` | 13 |  |  | محدّد أصلاً: EN English English |
| `/app/settings/notifications` | 22 |  |  |  |
| `/app/settings/privacy` | 10 | 2 |  | قريباً: Download JSON، Email me a full archive · شريط «قريباً» ظاهر على الحي |
| `/app/settings/profile` | 9 |  |  |  |
| `/app/settings/referrals` | 10 |  |  | شريط «قريباً» ظاهر على الحي |
| `/app/settings/security` | 11 |  |  |  |
| `/app/settings/team` | 8 |  |  | شريط «قريباً» ظاهر على الحي |
| `/app/video` | 24 |  |  | محدّد أصلاً: 16:9، History 30 |
| `/blog` | 4 |  |  |  |
| `/blog/video-prompts-that-move` | 5 |  |  |  |
| `/changelog` | 7 |  |  | محدّد أصلاً: All |
| `/contact` | 6 |  |  |  |
| `/creators` | 8 |  |  |  |
| `/developers` | 16 |  |  | محدّد أصلاً: cURL |
| `/enterprise` | 7 |  |  |  |
| `/explore` | 7 |  |  | محدّد أصلاً: All، Latest |
| `/explore/gen_u_pro_0` | 7 |  |  |  |
| `/forgot-password` | 3 |  |  |  |
| `/help` | 5 |  |  |  |
| `/help/create-your-first-image` | 6 |  |  |  |
| `/login` | 8 |  |  | محدّد أصلاً: Image |
| `/models` | 7 |  |  | محدّد أصلاً: All · شريط «قريباً» ظاهر على الحي |
| `/models/seedance-1-lite` | 4 |  |  |  |
| `/onboarding` | 12 |  |  |  |
| `/presets` | 57 |  |  | محدّد أصلاً: All 354، All، Popular |
| `/pricing` | 12 |  |  |  |
| `/privacy` | 4 |  |  |  |
| `/referral` | 4 |  |  |  |
| `/refunds` | 4 |  |  |  |
| `/reset-password` | 2 |  |  |  |
| `/s/:token` | 2 |  |  |  |
| `/signup` | 5 |  |  | محدّد أصلاً: Image |
| `/terms` | 4 |  |  |  |
| `/tools` | 4 |  |  |  |
| `/tools/audio` | 4 |  |  |  |
| `/tools/edit` | 4 |  |  |  |
| `/tools/image` | 4 |  |  |  |
| `/tools/video` | 4 |  |  |  |
| `/u/layla.creates` | 5 |  | 3 | pricing/overrides يرجّع {} على الحي · محدّد أصلاً: Published 9 |
| `/verify-email` | 2 |  |  |  |

## إصلاحات الجزء 1
- صفحة مستخدم في الأدمن (`/admin/users/[id]`) كانت 404 لكل مستخدم حقيقي → صارت تقرأ من قاعدة البيانات.
- المكتبة (عرض/تعديل/حذف/تجميع/مجلدات)، الإشعارات، الإعدادات (الملف/التفضيلات/الخصوصية/اسم المستخدم/الاستهلاك/سجل الرصيد)، وتسعير الكانفس — صارت حقيقية على Supabase مع فحص الملكية في كل مسار.
- الاستكشاف (Explore): يقرأ الأعمال المنشورة الحقيقية (بدون وسم «تجريبي»)، الإعجاب والمتابعة «قريباً».
- أي صفحة تطلب مسار لسه ما صار حقيقي: شريط «قريباً» أنيق بدل خطأ، والأزرار ترجع رسالة «قريباً ✦» ودّية.
- 🐞 وميض «السجل» أثناء التوليد: الروابط الموقّعة تبقى ثابتة لحدي قرب انتهائها + البطاقات ما تتعاد (اختبار e2e).
