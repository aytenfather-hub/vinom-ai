import 'server-only';
import { escapeHtml, type EmailContent, type EmailLocale } from './templates';

/**
 * Account and billing emails (welcome, receipts, reminders, credits, credit notes) in Arabic and
 * English. Pure builders: they return EmailContent for renderLayout, which adds the brand and the
 * footer. None of these is marketing, so none carries an unsubscribe link.
 *
 * Money arrives already formatted (amountText, e.g. "£12.00"). Dates are formatted here with Intl
 * ('en-GB' / 'ar-u-nu-latn', Western digits, UK time). There is no VAT: never mention it.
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

export function receiptEmail(
  l: EmailLocale,
  v: {
    name?: string | null;
    kind: ReceiptKind;
    description: Text;
    amountText: string;
    invoiceNumber: string;
    paidAt: DateInput;
    invoiceUrl: string;
    /** The buyer asked for immediate access and waived the 14-day cancellation right (credits). */
    immediateAccessConsent?: { at: DateInput };
  },
): EmailContent {
  const ar = l === 'ar';
  const subject: Record<ReceiptKind, Text> = {
    subscription: { en: 'Your VINOM subscription receipt', ar: 'إيصال اشتراكك في ڤينوم' },
    renewal: { en: 'Your VINOM renewal receipt', ar: 'إيصال تجديد اشتراكك في ڤينوم' },
    credits: { en: 'Your VINOM credits receipt', ar: 'إيصال شراء الرصيد في ڤينوم' },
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
    ? ar
      ? `طلبت الوصول الفوري وأكّدت أنك تفهم أنك تفقد حقك في الإلغاء خلال 14 يوماً بمجرد أن تبدأ باستخدام رصيدك (تم التأكيد في ${escapeHtml(formatEmailDate(l, v.immediateAccessConsent.at))}).`
      : `You asked for immediate access and confirmed you understand you lose your 14-day right to cancel once you start using your credits (confirmed on ${escapeHtml(formatEmailDate(l, v.immediateAccessConsent.at))}).`
    : undefined;
  return {
    eyebrow: ar ? 'إيصال' : 'Receipt',
    subject: `${subject[v.kind][l]} · ${v.invoiceNumber}`,
    preheader: ar ? `دفعت ${v.amountText}. الفاتورة مرفقة بصيغة PDF.` : `You paid ${v.amountText}. Your PDF invoice is attached.`,
    heading: heading[v.kind][l],
    paragraphs: [
      hi(l, v.name),
      lead[v.kind][l],
      ar ? 'أرفقنا فاتورتك بصيغة PDF مع هذا البريد، ويمكنك فتحها أيضاً من الزر أدناه.' : 'Your invoice is attached to this email as a PDF. You can also open it with the button below.',
    ],
    details: [
      { label: ar ? 'الوصف' : 'Description', value: v.description[l] },
      { label: ar ? 'المبلغ المدفوع' : 'Amount paid', value: v.amountText, ltr: true },
      { label: ar ? 'رقم الفاتورة' : 'Invoice number', value: v.invoiceNumber, ltr: true },
      { label: ar ? 'تاريخ الدفع' : 'Paid on', value: paid },
    ],
    callout: consent,
    button: { label: ar ? 'عرض الفاتورة' : 'View invoice', url: v.invoiceUrl, fallback: false },
    note: [
      ar ? `تجد كل فواتيرك في ${b(BILLING_PATH.ar)}.` : `All your invoices are in ${b(BILLING_PATH.en)}.`,
      QUESTIONS[l],
    ],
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

// ---------------------------------------------------------------------------------------- credit note

export function creditNoteEmail(
  l: EmailLocale,
  v: { name?: string | null; creditNoteNumber: string; invoiceNumber: string; amountText: string; url: string },
): EmailContent {
  const ar = l === 'ar';
  return {
    eyebrow: ar ? 'إشعار دائن' : 'Credit note',
    subject: ar ? `إشعار دائن ${v.creditNoteNumber} من ڤينوم` : `Your VINOM credit note ${v.creditNoteNumber}`,
    preheader: ar ? `${v.amountText} على الفاتورة ${v.invoiceNumber}.` : `${v.amountText} against invoice ${v.invoiceNumber}.`,
    heading: ar ? 'أصدرنا لك إشعاراً دائناً' : 'We’ve issued a credit note',
    paragraphs: [
      hi(l, v.name),
      ar
        ? `أصدرنا الإشعار الدائن ${bl(v.creditNoteNumber)} بمبلغ ${bl(v.amountText)} على الفاتورة ${bl(v.invoiceNumber)}.`
        : `We’ve issued credit note ${b(v.creditNoteNumber)} for ${b(v.amountText)} against invoice ${b(v.invoiceNumber)}.`,
      ar
        ? 'إذا كان المبلغ مستردّاً، فسيعود إلى وسيلة الدفع التي استخدمتها، وعادةً يظهر خلال 5 إلى 10 أيام عمل حسب البنك.'
        : 'If it’s a refund, it goes back to the payment method you used. Banks usually take 5 to 10 working days to show it.',
    ],
    details: [
      { label: ar ? 'رقم الإشعار' : 'Credit note', value: v.creditNoteNumber, ltr: true },
      { label: ar ? 'الفاتورة الأصلية' : 'Original invoice', value: v.invoiceNumber, ltr: true },
      { label: ar ? 'المبلغ' : 'Amount', value: v.amountText, ltr: true },
    ],
    button: { label: ar ? 'عرض الإشعار الدائن' : 'View credit note', url: v.url, fallback: false },
    note: [QUESTIONS[l]],
    reason: BILLING_REASON[l],
  };
}
