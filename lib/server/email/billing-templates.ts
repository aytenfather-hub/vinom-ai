import 'server-only';
import { escapeHtml, type EmailContent, type EmailLocale } from './templates';

/**
 * Account and billing emails (welcome, order confirmations, reminders, credits, refund records) in Arabic and
 * English. Pure builders: they return EmailContent for renderLayout, which adds the brand and the
 * footer. None of these is marketing, so none carries an unsubscribe link.
 *
 * Money arrives already formatted (amountText, e.g. "£12.00"). Dates are formatted here with Intl
 * ('en-GB' / 'ar-u-nu-latn', Western digits, UK time). Stripe is the merchant of record and handles any tax:
 * these emails never show a tax line of ours.
 */

type Text = { en: string; ar: string };
export type DateInput = string | number | Date;

/** "20 December 2026" / "20 ديسمبر 2026" (Western digits, UK time). Bad input comes back as given. */
export function formatEmailDate(l: EmailLocale, d: DateInput): string {
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime())) return String(d);
  return new Intl.DateTimeFormat(l === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' }).format(date);
}

const num = (n: number) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 }).format(n);

const hi = (l: EmailLocale, name?: string | null) => {
  const n = name?.trim();
  return l === 'ar' ? (n ? `أهلاً ${escapeHtml(n)}،` : 'أهلاً،') : n ? `Hi ${escapeHtml(n)},` : 'Hi,';
};
const b = (s: string) => `<b>${escapeHtml(s)}</b>`;
/** Bold and left-to-right: amounts, invoice numbers, dates with digits inside Arabic text. */
const bl = (s: string) => `<b dir="ltr" style="unicode-bidi:embed;">${escapeHtml(s)}</b>`;

// No-break spaces keep the path on one line.
const BILLING_PATH: Text = { en: 'Account\u00A0→\u00A0Billing', ar: 'الحساب\u00A0←\u00A0الفوترة' };
const BILLING_REASON: Text = {
  en: 'This is a service email about your VINOM account and billing.',
  ar: 'هذه رسالة خدمة تخص حسابك ومدفوعاتك في ڤينوم.',
};
const QUESTIONS: Text = {
  en: 'Questions about a payment? Just reply to this email.',
  ar: 'عندك سؤال عن الدفع؟ ردّ على هذا البريد مباشرة.',
};

// ---------------------------------------------------------------------------------------- welcome

export function welcomeEmail(l: EmailLocale, v: { name?: string | null; appUrl: string }): EmailContent {
  const ar = l === 'ar';
  return {
    eyebrow: ar ? 'أهلاً بك' : 'Welcome',
    subject: ar ? 'أهلاً بك في ڤينوم' : 'Welcome to VINOM',
    preheader: ar ? 'حسابك جاهز. ابدأ أول عمل لك الآن.' : 'Your account is ready. Make your first piece now.',
    heading: ar ? 'حسابك جاهز' : 'You’re in',
    paragraphs: [
      hi(l, v.name),
      ar
        ? 'يسعدنا انضمامك إلى ڤينوم. اكتب فكرتك بكلماتك، ونحوّلها إلى صور وفيديو جاهزة للنشر.'
        : 'Glad you’re here. Describe an idea in your own words and VINOM turns it into images and video you can post.',
    ],
    items: (ar
      ? ['ابدأ بوصف بسيط، ثم عدّل عليه حتى يعجبك.', 'جرّب الصورة أولاً، ثم حرّكها إلى فيديو.', 'كل أعمالك محفوظة في مكتبتك.']
      : ['Start with a simple description, then refine it.', 'Try an image first, then bring it to life as video.', 'Everything you make is saved in your library.']
    ).map((t) => ({ html: escapeHtml(t), text: t })),
    button: { label: ar ? 'افتح الاستوديو' : 'Open the studio', url: v.appUrl, fallback: false },
    note: [ar ? 'نحتاج مساعدة؟ ردّ على هذا البريد وسنرد عليك.' : 'Need a hand? Reply to this email and we’ll get back to you.'],
  };
}

// ---------------------------------------------------------------------------------------- receipt

export type ReceiptKind = 'subscription' | 'renewal' | 'credits';

/** The sentence every order confirmation repeats from the agreement box (same rule as the box and the Refund Policy). */
export const IMMEDIATE_ACCESS_ACK: Text = {
  en: 'You asked for the service to start immediately. You can get a full refund within 14 days if you have not used any credits. Once any credits have been used, the amount is not refunded, except under the Refund Policy.',
  ar: 'طلبت بدء الخدمة فوراً. يمكنك استرداد المبلغ كاملاً خلال 14 يوماً إذا لم تستخدم أي رصيد. وبعد استخدام أي رصيد لا يُسترد المبلغ، إلا وفق سياسة الاسترداد.',
};

/** A link whose visible text is the URL itself, so the plain-text version keeps it. */
const urlLink = (url: string) => `<a href="${escapeHtml(url)}" dir="ltr" style="unicode-bidi:embed;">${escapeHtml(url)}</a>`;

/**
 * Order confirmation (subject keeps "receipt" wording out: Stripe, the merchant of record, sends the official receipt).
 * Carries the amount, the plan or pack, the immediate-access acknowledgement and the exact Terms version of the order.
 */
export function receiptEmail(
  l: EmailLocale,
  v: {
    name?: string | null;
    kind: ReceiptKind;
    /** the plan or credit pack */
    description: Text;
    /** what Stripe charged, formatted */
    amountText: string;
    /** our order record number (VIN-…) */
    recordNumber: string;
    paidAt: DateInput;
    /** Account → Billing, where the order record PDF is */
    recordUrl: string;
    /** Stripe's official receipt for this payment */
    stripeReceiptUrl?: string;
    /** The buyer asked for immediate access and acknowledged losing the 14-day right once they start using the credits. */
    immediateAccessConsent?: { at: DateInput };
    /** The Terms version that applied to this order, and its permanent link. */
    terms?: { version: string; url: string };
  },
): EmailContent {
  const ar = l === 'ar';
  const subject: Record<ReceiptKind, Text> = {
    subscription: { en: 'Your VINOM order confirmation', ar: 'تأكيد طلبك في ڤينوم' },
    renewal: { en: 'Your VINOM plan has renewed', ar: 'تم تجديد اشتراكك في ڤينوم' },
    credits: { en: 'Your VINOM credits order', ar: 'تأكيد طلب الرصيد في ڤينوم' },
  };
  const heading: Record<ReceiptKind, Text> = {
    subscription: { en: 'Thanks, your plan is active', ar: 'شكراً، اشتراكك فعّال الآن' },
    renewal: { en: 'Thanks, your plan has renewed', ar: 'شكراً، تم تجديد اشتراكك' },
    credits: { en: 'Thanks, your credits are ready', ar: 'شكراً، رصيدك جاهز' },
  };
  const lead: Record<ReceiptKind, Text> = {
    subscription: { en: 'Your payment went through and your plan is ready to use.', ar: 'تمت عملية الدفع بنجاح واشتراكك جاهز للاستخدام.' },
    renewal: { en: 'Your plan renewed and your payment went through. Nothing else to do.', ar: 'تم تجديد اشتراكك ونجحت عملية الدفع. لا شيء آخر مطلوب منك.' },
    credits: { en: 'Your payment went through and the credits are already in your account.', ar: 'تمت عملية الدفع بنجاح والرصيد أُضيف إلى حسابك.' },
  };
  const paid = formatEmailDate(l, v.paidAt);
  const consent = v.immediateAccessConsent
    ? `${escapeHtml(IMMEDIATE_ACCESS_ACK[l])} ${
        ar ? `(تم التأكيد في ${escapeHtml(formatEmailDate(l, v.immediateAccessConsent.at))}.)` : `(Confirmed on ${escapeHtml(formatEmailDate(l, v.immediateAccessConsent.at))}.)`
      }`
    : undefined;
  const notes: string[] = [];
  if (v.stripeReceiptUrl) notes.push(ar ? `إيصال الدفع الرسمي من Stripe: ${urlLink(v.stripeReceiptUrl)}` : `Stripe’s official payment receipt: ${urlLink(v.stripeReceiptUrl)}`);
  if (v.terms)
    notes.push(
      ar
        ? `الشروط التي طُبّقت على هذا الطلب (النسخة ${bl(v.terms.version)}): ${urlLink(v.terms.url)}`
        : `The Terms that applied to this order (version ${b(v.terms.version)}): ${urlLink(v.terms.url)}`,
    );
  notes.push(ar ? `تجد كل سجلات طلباتك في ${b(BILLING_PATH.ar)}.` : `All your order records are in ${b(BILLING_PATH.en)}.`, QUESTIONS[l]);
  return {
    eyebrow: ar ? 'تأكيد الطلب' : 'Order confirmation',
    subject: `${subject[v.kind][l]} · ${v.recordNumber}`,
    preheader: ar ? `دفعت ${v.amountText}. سجل الطلب مرفق بصيغة PDF.` : `You paid ${v.amountText}. Your order record is attached as a PDF.`,
    heading: heading[v.kind][l],
    paragraphs: [
      hi(l, v.name),
      lead[v.kind][l],
      ar
        ? 'تتم المدفوعات عبر Stripe، والبائع الرسمي (Merchant of Record) هو Link / Lemon Squeezy LLC، شركة تابعة لـStripe، وترسل لك إيصال الدفع الرسمي. أرفقنا سجل طلبك بصيغة PDF.'
        : 'Payments are processed through Stripe. The merchant of record is Link / Lemon Squeezy LLC, a Stripe company, which sends you the official payment receipt. Your order record is attached as a PDF.',
    ],
    details: [
      { label: ar ? 'الباقة أو الرصيد' : 'Plan or pack', value: v.description[l] },
      { label: ar ? 'المبلغ المدفوع' : 'Amount paid', value: v.amountText, ltr: true },
      { label: ar ? 'رقم سجل الطلب' : 'Order record no.', value: v.recordNumber, ltr: true },
      { label: ar ? 'تاريخ الدفع' : 'Paid on', value: paid },
      ...(v.terms ? [{ label: ar ? 'نسخة الشروط' : 'Terms version', value: v.terms.version, ltr: true }] : []),
    ],
    callout: consent,
    button: { label: ar ? 'عرض سجل الطلب' : 'View order record', url: v.recordUrl, fallback: false },
    note: notes,
    reason: BILLING_REASON[l],
  };
}

// ---------------------------------------------------------------------------------------- renewal reminder

export function renewalReminderEmail(
  l: EmailLocale,
  v: { name?: string | null; planName: string; amountText: string; renewsOn: DateInput; interval: 'yearly' | 'monthly'; manageUrl: string },
): EmailContent {
  const ar = l === 'ar';
  const date = formatEmailDate(l, v.renewsOn);
  const yearly = v.interval === 'yearly';
  return {
    eyebrow: ar ? 'تذكير بالتجديد' : 'Renewal reminder',
    subject: ar ? `يتجدد اشتراكك في ڤينوم في ${date}` : `Your VINOM plan renews on ${date}`,
    preheader: ar ? `${v.amountText} في ${date}. يمكنك الإلغاء قبلها في أي وقت.` : `${v.amountText} on ${date}. You can cancel any time before then.`,
    heading: ar ? 'اشتراكك يتجدد قريباً' : 'Your plan renews soon',
    paragraphs: [
      hi(l, v.name),
      ar
        ? `اشتراكك ${yearly ? 'السنوي' : 'الشهري'} في خطة ${b(v.planName)} يتجدد تلقائياً في ${b(date)}، وسنخصم ${bl(v.amountText)} من وسيلة الدفع المحفوظة.`
        : `Your ${yearly ? 'yearly' : 'monthly'} ${b(v.planName)} plan renews automatically on ${b(date)}, and we’ll charge ${b(v.amountText)} to your saved payment method.`,
      ar
        ? `إذا أردت الاستمرار، لا تحتاج أن تفعل شيئاً. لإلغاء التجديد أو تغيير الخطة، ادخل إلى ${b(BILLING_PATH.ar)} قبل ${b(date)}.`
        : `Want to keep going? There’s nothing to do. To cancel or change your plan, go to ${b(BILLING_PATH.en)} before ${b(date)}.`,
    ],
    details: [
      { label: ar ? 'الخطة' : 'Plan', value: `${v.planName} · ${ar ? (yearly ? 'سنوي' : 'شهري') : yearly ? 'Yearly' : 'Monthly'}` },
      { label: ar ? 'المبلغ' : 'Amount', value: v.amountText, ltr: true },
      { label: ar ? 'تاريخ التجديد' : 'Renews on', value: date },
    ],
    button: { label: ar ? 'إدارة الاشتراك' : 'Manage billing', url: v.manageUrl, fallback: false },
    note: [
      ar ? 'إذا ألغيت، يبقى اشتراكك فعّالاً حتى نهاية الفترة المدفوعة ولن يُخصم منك أي مبلغ بعدها.' : 'If you cancel, your plan stays active until the end of the period you’ve paid for, and you won’t be charged again.',
      QUESTIONS[l],
    ],
    reason: BILLING_REASON[l],
  };
}

// ---------------------------------------------------------------------------------------- trial ending

export function trialEndingEmail(
  l: EmailLocale,
  v: { name?: string | null; planName: string; amountText: string; chargesOn: DateInput; manageUrl: string },
): EmailContent {
  const ar = l === 'ar';
  const date = formatEmailDate(l, v.chargesOn);
  return {
    eyebrow: ar ? 'الفترة التجريبية' : 'Free trial',
    subject: ar ? `تنتهي فترتك التجريبية في ${date}` : `Your VINOM trial ends on ${date}`,
    preheader: ar ? `بعدها يبدأ اشتراك ${v.planName} بمبلغ ${v.amountText}.` : `Then ${v.planName} starts at ${v.amountText}.`,
    heading: ar ? 'فترتك التجريبية تنتهي قريباً' : 'Your trial ends soon',
    paragraphs: [
      hi(l, v.name),
      ar
        ? `تنتهي فترتك التجريبية المجانية في ${b(date)}. بعدها يبدأ اشتراكك في خطة ${b(v.planName)} وسنخصم ${bl(v.amountText)} من وسيلة الدفع المحفوظة.`
        : `Your free trial ends on ${b(date)}. Then your ${b(v.planName)} plan starts and we’ll charge ${b(v.amountText)} to your saved payment method.`,
      ar
        ? `لا تريد المتابعة؟ ألغِ من ${b(BILLING_PATH.ar)} قبل ${b(date)} ولن يُخصم منك شيء.`
        : `Not for you? Cancel in ${b(BILLING_PATH.en)} before ${b(date)} and you won’t be charged.`,
    ],
    details: [
      { label: ar ? 'الخطة' : 'Plan', value: v.planName },
      { label: ar ? 'المبلغ' : 'Amount', value: v.amountText, ltr: true },
      { label: ar ? 'أول خصم' : 'First charge', value: date },
    ],
    button: { label: ar ? 'إدارة الاشتراك' : 'Manage billing', url: v.manageUrl, fallback: false },
    note: [QUESTIONS[l]],
    reason: BILLING_REASON[l],
  };
}

// ---------------------------------------------------------------------------------------- credits

export function lowCreditsEmail(l: EmailLocale, v: { name?: string | null; balance: number; topUpUrl: string }): EmailContent {
  const ar = l === 'ar';
  const n = num(v.balance);
  return {
    eyebrow: ar ? 'الرصيد' : 'Credits',
    subject: ar ? 'رصيدك في ڤينوم أوشك على النفاد' : 'You’re running low on VINOM credits',
    preheader: ar ? `باقي لك ${n} رصيد.` : `You have ${n} credits left.`,
    heading: ar ? 'رصيدك أوشك على النفاد' : 'Running low on credits',
    paragraphs: [
      hi(l, v.name),
      ar
        ? `باقي في حسابك ${bl(n)} رصيد. اشحن الآن حتى لا يتوقف عملك في منتصف الطريق.`
        : `You have ${b(n)} credits left. Top up now so nothing stops mid-project.`,
    ],
    details: [{ label: ar ? 'الرصيد الحالي' : 'Current balance', value: n, ltr: true }],
    button: { label: ar ? 'اشحن رصيدك' : 'Top up credits', url: v.topUpUrl, fallback: false },
    note: [ar ? 'الرصيد الذي تشتريه يُضاف إلى حسابك فوراً.' : 'Credits you buy are added to your account straight away.'],
    reason: BILLING_REASON[l],
  };
}

export function creditsExhaustedEmail(l: EmailLocale, v: { name?: string | null; topUpUrl: string }): EmailContent {
  const ar = l === 'ar';
  return {
    eyebrow: ar ? 'الرصيد' : 'Credits',
    subject: ar ? 'نفد رصيدك في ڤينوم' : 'You’re out of VINOM credits',
    preheader: ar ? 'اشحن رصيدك لتكمل من حيث توقفت.' : 'Top up to pick up where you left off.',
    heading: ar ? 'نفد رصيدك' : 'You’re out of credits',
    paragraphs: [
      hi(l, v.name),
      ar
        ? 'استخدمت كل رصيدك. أعمالك محفوظة كما هي، وبمجرد الشحن تكمل من حيث توقفت.'
        : 'You’ve used all your credits. Everything you made is safe, and once you top up you can pick up right where you left off.',
    ],
    details: [{ label: ar ? 'الرصيد الحالي' : 'Current balance', value: '0', ltr: true }],
    button: { label: ar ? 'اشحن رصيدك' : 'Top up credits', url: v.topUpUrl, fallback: false },
    note: [ar ? 'الرصيد الذي تشتريه يُضاف إلى حسابك فوراً.' : 'Credits you buy are added to your account straight away.'],
    reason: BILLING_REASON[l],
  };
}

// ---------------------------------------------------------------------------------------- free trial credits
// Wording from the owner (Dec 2026). No pressure, no fake countdown: the date, what is left, and where the plans are.

const TRIAL_FOOT: Text = {
  en: 'This is a service email about the free trial credits on your VINOM account.',
  ar: 'هذه رسالة خدمة عن رصيد التجربة المجاني في حسابك على ڤينوم.',
};

/** 3 days before the trial credits expire, if some are left. */
export function trialCreditsEndingEmail(
  l: EmailLocale,
  v: { name?: string | null; balance: number; expiresOn: DateInput; fromPrice: string; startUrl: string; plansUrl: string },
): EmailContent {
  const ar = l === 'ar';
  const date = formatEmailDate(l, v.expiresOn);
  const n = num(v.balance);
  return {
    eyebrow: ar ? 'رصيد التجربة' : 'Free trial credits',
    subject: ar ? 'رصيدك المجاني في VINOM بينتهي بعد 3 أيام ⏳' : 'Your free VINOM credits expire in 3 days ⏳',
    preheader: ar ? `باقي عندك ${n} ✦، وبينتهي يوم ${date}.` : `You still have ${n} ✦, expiring on ${date}.`,
    heading: ar ? 'رصيد التجربة بينتهي بعد 3 أيام' : 'Your trial credits expire in 3 days',
    paragraphs: [
      hi(l, v.name),
      ar
        ? `باقي عندك ${bl(`${n} ✦`)} من رصيد التجربة المجاني، وبينتهي يوم ${b(date)}.`
        : `You still have ${b(`${n} ✦`)} of free trial credits, expiring on ${b(date)}.`,
      ar
        ? 'استعملو قبل ما ينتهي: صمّم صورة، أو حوّلها لفيديو، أو جرّب صوت عربي طبيعي.'
        : 'Use them before they’re gone: create an image, turn it into a video, or try a natural Arabic voice.',
    ],
    details: [
      { label: ar ? 'رصيد التجربة' : 'Trial credits left', value: `${n} ✦`, ltr: true },
      { label: ar ? 'ينتهي يوم' : 'Expires on', value: date },
    ],
    button: { label: ar ? 'ابدأ الحين' : 'Start now', url: v.startUrl, fallback: false },
    note: [
      v.fromPrice
        ? ar
          ? `رصيد التجربة ما بيتجدد بعد الانتهاء. لو عايز تكمّل، الباقات تبدأ من ${v.fromPrice} في الشهر، والتكلفة بتظهر ليك قبل كل توليد.`
          : `Trial credits don’t renew. To keep creating, plans start at ${v.fromPrice}/month, and you always see the cost before you generate.`
        : ar
          ? 'رصيد التجربة ما بيتجدد بعد الانتهاء، والتكلفة بتظهر ليك قبل كل توليد.'
          : 'Trial credits don’t renew, and you always see the cost before you generate.',
      ar ? 'فريق VINOM' : '— The VINOM team',
    ],
    reason: TRIAL_FOOT[l],
  };
}

/** The day the trial ends, if credits were left unused (they are removed). */
export function trialCreditsExpiredEmail(
  l: EmailLocale,
  v: { name?: string | null; expired: number; made: number; days: number; fromPrice: string; plansUrl: string; libraryUrl: string; appUrl?: string },
): EmailContent {
  const ar = l === 'ar';
  const n = num(v.expired);
  const made = num(v.made);
  return {
    eyebrow: ar ? 'رصيد التجربة' : 'Free trial credits',
    subject: ar ? 'انتهى رصيد التجربة في VINOM' : 'Your VINOM trial credits have ended',
    // plans are only mentioned while they can be bought (a price is given only then)
    preheader: v.fromPrice
      ? ar ? 'أعمالك محفوظة، والباقات متاحة متى ما حبيت تكمّل.' : 'Everything you made is saved. Plans are there whenever you want more.'
      : ar ? 'أعمالك محفوظة في مكتبتك.' : 'Everything you made is saved in your library.',
    heading: ar ? 'انتهى رصيد التجربة' : 'Your trial credits have ended',
    paragraphs: [
      hi(l, v.name),
      ar
        ? `انتهت مدة رصيد التجربة المجاني (${num(v.days)} يوم)، واتشال الباقي منه (${bl(`${n} ✦`)}). أي رصيد اشتريتو ما بيتأثر.`
        : `Your free trial period (${num(v.days)} days) has ended and the unused ${b(`${n} ✦`)} were removed. Any credits you bought are not affected.`,
      v.made > 0
        ? ar
          ? v.made === 1
            ? 'في فترة التجربة عملت عمل واحد، وهو محفوظ في مكتبتك.'
            : v.made === 2
              ? 'في فترة التجربة عملت عملين، وهم محفوظين في مكتبتك.'
              : `في فترة التجربة عملت ${bl(made)} ${v.made <= 10 ? 'أعمال' : 'عمل'}، وكلها محفوظة في مكتبتك.`
          : v.made === 1 ? 'During your trial you made one piece, and it is saved in your library.' : `During your trial you made ${b(made)} pieces, and they are all saved in your library.`
        : ar
          ? 'حسابك وإعداداتك محفوظة زي ما هي.'
          : 'Your account and settings are saved as they are.',
      ...(v.fromPrice
        ? [ar
          ? `لو عايز تكمّل، الباقات تبدأ من ${v.fromPrice} في الشهر، والتكلفة بتظهر ليك قبل كل توليد.`
          : `To keep creating, plans start at ${v.fromPrice}/month, and you always see the cost before you generate.`]
        : []),
    ],
    // no price while plans can't be bought on the site (payments.live off): the button opens the app instead
    button: v.fromPrice
      ? { label: ar ? 'شوف الباقات' : 'See plans', url: v.plansUrl, fallback: false }
      : { label: ar ? 'افتح ڤينوم' : 'Open VINOM', url: v.appUrl ?? v.plansUrl, fallback: false },
    note: [ar ? `مكتبتك: ${v.libraryUrl}` : `Your library: ${v.libraryUrl}`, ar ? 'فريق VINOM' : '— The VINOM team'],
    reason: TRIAL_FOOT[l],
  };
}

/** The trial credits are used up (balance at zero) before the end date. */
export function trialCreditsOutEmail(l: EmailLocale, v: { name?: string | null; fromPrice: string; plansUrl: string; appUrl?: string }): EmailContent {
  const ar = l === 'ar';
  return {
    eyebrow: ar ? 'رصيد التجربة' : 'Free trial credits',
    subject: ar ? 'خلص رصيد التجربة في VINOM' : 'You’ve used your VINOM trial credits',
    // plans are only mentioned while they can be bought (a price is given only then)
    preheader: v.fromPrice
      ? ar ? 'أعمالك محفوظة، والباقات متاحة متى ما حبيت تكمّل.' : 'Everything you made is saved. Plans are there whenever you want more.'
      : ar ? 'أعمالك محفوظة في مكتبتك.' : 'Everything you made is saved in your library.',
    heading: ar ? 'خلص رصيد التجربة' : 'You’ve used your trial credits',
    paragraphs: [
      hi(l, v.name),
      ar
        ? 'استعملت كل رصيد التجربة المجاني. أعمالك محفوظة في مكتبتك زي ما هي.'
        : 'You’ve used all your free trial credits. Everything you made is saved in your library.',
      ...(v.fromPrice
        ? [ar
          ? `لو عايز تكمّل، الباقات تبدأ من ${v.fromPrice} في الشهر، والتكلفة بتظهر ليك قبل كل توليد.`
          : `To keep creating, plans start at ${v.fromPrice}/month, and you always see the cost before you generate.`]
        : []),
    ],
    // no price while plans can't be bought on the site (payments.live off): the button opens the app instead
    button: v.fromPrice
      ? { label: ar ? 'شوف الباقات' : 'See plans', url: v.plansUrl, fallback: false }
      : { label: ar ? 'افتح ڤينوم' : 'Open VINOM', url: v.appUrl ?? v.plansUrl, fallback: false },
    note: [ar ? 'رصيد التجربة مرة واحدة لكل حساب وما بيتجدد.' : 'Trial credits are once per account and don’t renew.', ar ? 'فريق VINOM' : '— The VINOM team'],
    reason: TRIAL_FOOT[l],
  };
}

// ---------------------------------------------------------------------------------------- credit note

export function creditNoteEmail(
  l: EmailLocale,
  v: { name?: string | null; creditNoteNumber: string; invoiceNumber: string; amountText: string; url: string; stripeReceiptUrl?: string },
): EmailContent {
  const ar = l === 'ar';
  return {
    eyebrow: ar ? 'سجل استرداد' : 'Refund record',
    subject: ar ? `سجل الاسترداد ${v.creditNoteNumber} من ڤينوم` : `Your VINOM refund record ${v.creditNoteNumber}`,
    preheader: ar ? `${v.amountText} عن الطلب ${v.invoiceNumber}.` : `${v.amountText} for order ${v.invoiceNumber}.`,
    heading: ar ? 'تم استرداد المبلغ' : 'Your refund is on its way',
    paragraphs: [
      hi(l, v.name),
      ar
        ? `أعاد Stripe مبلغ ${bl(v.amountText)} عن الطلب ${bl(v.invoiceNumber)}. رقم سجل الاسترداد ${bl(v.creditNoteNumber)}.`
        : `Stripe has refunded ${b(v.amountText)} for order ${b(v.invoiceNumber)}. Refund record ${b(v.creditNoteNumber)}.`,
      ar
        ? 'إذا كان المبلغ مستردّاً، فسيعود إلى وسيلة الدفع التي استخدمتها، وعادةً يظهر خلال 5 إلى 10 أيام عمل حسب البنك.'
        : 'If it’s a refund, it goes back to the payment method you used. Banks usually take 5 to 10 working days to show it.',
    ],
    details: [
      { label: ar ? 'رقم سجل الاسترداد' : 'Refund record', value: v.creditNoteNumber, ltr: true },
      { label: ar ? 'الطلب الأصلي' : 'Original order', value: v.invoiceNumber, ltr: true },
      { label: ar ? 'المبلغ' : 'Amount', value: v.amountText, ltr: true },
    ],
    button: { label: ar ? 'عرض سجل الاسترداد' : 'View refund record', url: v.url, fallback: false },
    note: [...(v.stripeReceiptUrl ? [ar ? `إيصال Stripe الرسمي: ${urlLink(v.stripeReceiptUrl)}` : `Stripe’s official receipt: ${urlLink(v.stripeReceiptUrl)}`] : []), QUESTIONS[l]],
    reason: BILLING_REASON[l],
  };
}
