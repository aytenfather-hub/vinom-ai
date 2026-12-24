# Ad tracking (GA4, Google Ads, Meta Pixel): how to turn it on

The code is complete and on the site, but it does **nothing** until all four steps below are done.
Without them the site does not load any tracker, does not ask for any extra request, and the cookie banner
stays as it is ("We don't use advertising cookies").

## What it does once it is on

- Nothing loads before a choice in the cookie banner. "Accept all" and "Reject all" are the same size.
- **Analytics** (switch in the banner) → Google Analytics 4 only.
- **Advertising** (switch in the banner) → Google Ads and Meta Pixel only.
- Google runs in Consent Mode v2: everything is "denied" until the visitor's choice is applied.
- Turning a choice off later stops it at once and deletes its cookies (`_ga*`, `_gcl_*`, `_fbp`, `_fbc`).
- The `ads.tracking` switch (Admin → Feature flags) stops every tracker for everyone within 5 minutes, without a deploy.
- Events:
  - `page_view` / `PageView` on every page.
  - `sign_up` / Google Ads sign-up conversion / Meta `CompleteRegistration`: once, right after the e-mail is
    confirmed (or the first Google/Apple sign-in).
  - `purchase` / Google Ads purchase conversion / Meta `Purchase`: with the **real paid amount and currency**,
    read from the order after Stripe's webhook marked it paid. Test-mode payments are never reported.
- No secret key is needed: these IDs are public by design.

## Step 1: the IDs (you put them in Hostinger)

hPanel → Websites → vinomai.com → Node.js → **Environment variables** → add (names exactly as written):

| Name | Example | Where to find it |
|---|---|---|
| `GA4_MEASUREMENT_ID` | `G-AB12CD34EF` | Google Analytics → Admin → Data streams → Web → Measurement ID |
| `GOOGLE_ADS_ID` | `AW-123456789` | Google Ads → Tools → Conversions → any conversion → Tag setup → "Use Google tag" → the `AW-` ID |
| `GOOGLE_ADS_SIGNUP_LABEL` | `AbCdEfGh123` | Google Ads → create a conversion "Sign-up" (Website, manual) → Tag setup → the part after `AW-…/` in `send_to` |
| `GOOGLE_ADS_PURCHASE_LABEL` | `XyZ987abc` | Same, for a conversion "Purchase" (use "different value for each conversion") |
| `META_PIXEL_ID` | `1234567890123456` | Meta Events Manager → Data sources → your pixel → Pixel ID |

Any one of them is enough to start (for example only `META_PIXEL_ID`). A wrong-looking value is ignored.
Then **redeploy** (Deployments → Redeploy), because the pages are built with these values.

## Step 2: approve the policy text (below), then I publish it as a new legal version

The current Cookie Policy and Privacy Policy say we do not use advertising cookies and do not share data for
advertising. With Meta and Google Ads on, that is no longer true, so they must change **before** the switch is on.
Proposed text (English is the governing version):

### Cookie Policy: replace "In short" and section 2 c) and d)

> **In short:** We use the cookies needed to run VINOM and remember your preferences. **With your consent only**, we
> also use analytics (Google Analytics) and advertising cookies (Google Ads, Meta) to measure our ads. They are off
> until you turn them on, and "Reject all" is as easy as "Accept all".

**c) Analytics (only with your consent).** Google Analytics 4 counts visits and pages in aggregate so we can improve
VINOM. It runs only if you turn on "Analytics" in Cookie settings, in Google's Consent Mode.

**d) Advertising (only with your consent).** Google Ads and the Meta Pixel tell us which of our ads bring visitors,
sign-ups and purchases. If you turn on "Advertising", Google and Meta receive the VINOM pages you visit, the fact
that you signed up or bought (with the amount and currency), and their own cookie identifiers. We never send them
your prompts, uploads, results, name or e-mail address. They run only if you turn this on, and stop when you turn it off.

Cookie table, add:

| Name | Provider | Category | Purpose | Duration |
|---|---|---|---|---|
| `_ga`, `_ga_<ID>` | Google | Analytics (consent) | counts visits in aggregate | up to 2 years |
| `_gcl_au` | Google | Advertising (consent) | links a visit to a Google ad click | 90 days |
| `_fbp`, `_fbc` | Meta | Advertising (consent) | links a visit to a Meta ad click | 90 days |
| `vinom_conv` | VINOM | Advertising/analytics (consent) | reports one sign-up after e-mail confirmation | 15 minutes |

### Privacy Policy: section 5

Replace "We **do not sell** your personal data and do not share it for third-party advertising." with:

> We **do not sell** your personal data. **Only if you accept advertising cookies**, Google and Meta receive the VINOM
> pages you visit and whether you signed up or bought, to measure our ads (see our Cookie Policy). Otherwise we
> share your data only with:

And add Google (Analytics, Ads) and Meta Platforms Ireland to the provider list, purpose "ad measurement, only with
cookie consent", lawful basis "consent".

### Arabic (same meaning)

- Cookies "باختصار": «نستخدم الكوكيز اللازمة لتشغيل ڤينوم وتذكّر تفضيلاتك. **وبموافقتك فقط** نستخدم أيضاً كوكيز الإحصاءات (Google Analytics) والإعلانات (Google Ads وMeta) لقياس إعلاناتنا. تبقى مطفأة حتى تفعّلها، و«رفض الكل» بسهولة «قبول الكل».»
- c) «**الإحصاءات (بموافقتك فقط).** يحسب Google Analytics 4 الزيارات والصفحات بشكل مجمّع لنحسّن ڤينوم. لا يعمل إلا إذا فعّلت «الإحصاءات» في إعدادات الكوكيز.»
- d) «**الإعلانات (بموافقتك فقط).** تخبرنا إعلانات Google وMeta Pixel أي إعلاناتنا جلبت زواراً وتسجيلات ومشتريات. إذا فعّلت «الإعلانات» تستلم Google وMeta صفحات ڤينوم التي تزورها، وهل سجّلت أو اشتريت (مع المبلغ والعملة)، ومعرّفات الكوكيز الخاصة بها. لا نرسل لها أبداً أوامرك أو ملفاتك أو نتائجك أو اسمك أو بريدك. لا تعمل إلا إذا فعّلتها، وتتوقف عندما تطفئها.»
- Privacy 5: «نحن **لا نبيع** بياناتك الشخصية. **وفقط إذا قبلت كوكيز الإعلانات** تستلم Google وMeta صفحات ڤينوم التي تزورها وهل سجّلت أو اشتريت، لقياس إعلاناتنا (راجع سياسة الكوكيز). وفيما عدا ذلك لا نشاركها إلا مع:»

Lawyer-review note: Meta and Google act as independent controllers for some of this data; the Privacy Policy should
name them and the transfer basis (both use the EU-US / UK Extension Data Privacy Framework).

## Step 3: switch on

Admin → Feature flags → `ads.tracking` → on. (Off by default.)

## Step 4: check it

Google Tag Assistant / Meta Pixel Helper on vinomai.com: before the banner choice nothing loads; after "Accept all"
`page_view` and `PageView` fire; after "Reject all" nothing.

## Code

- `lib/tracking/ids.ts`: reads and checks the IDs, consent check for the server.
- `components/consent/ad-tracking.tsx`: the loader and the events.
- `components/consent/consent-banner.tsx`, `consent-store.ts`: the separate Advertising choice (cookie `vinom_consent` v2).
- `app/api/tracking/route.ts`: the `ads.tracking` switch. `app/api/tracking/conversion/route.ts`: the paid amount (read only).
- `app/api/auth/callback/route.ts`: marks a fresh sign-up (`vinom_conv`) when the visitor accepted tracking.
