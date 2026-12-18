import 'server-only';

/**
 * Branded VINOM AI emails, Arabic and English. Light "Bone" theme from brand/tokens.json (the brand
 * guide puts documents on Bone); the one action is an ember button with ink text, as everywhere else.
 * Table layout + inline styles so Gmail, Outlook and Apple Mail all render it. Every value from the
 * outside (names, emails, alert titles) is HTML-escaped.
 */

export type EmailLocale = 'en' | 'ar';

const C = {
  ground: '#F6F3EC', // ink (light)
  card: '#FFFFFF', // surface-1 (light)
  well: '#EFEAE1', // surface-2 (light)
  line: '#D9D2C5', // line (light)
  text: '#0B0A0F', // text (light)
  muted: '#5E5866', // text-muted (light)
  ember: '#FF4A1C', // ember
  onEmber: '#0B0A0F', // on-ember
  emberInk: '#C2300A', // ember-ink (light)
  warning: '#8A5A00', // warning (light)
  danger: '#B3123E', // danger (light)
} as const;

const FONT = {
  en: "Inter, 'Helvetica Neue', Arial, sans-serif",
  ar: "'IBM Plex Sans Arabic', Tahoma, 'Segoe UI', Arial, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace",
};

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export type EmailContent = {
  subject: string;
  /** Short line shown after the subject in the inbox list. */
  preheader: string;
  heading: string;
  /** Paragraphs. May contain <b>…</b> made by this file only; outside values are escaped before. */
  paragraphs: string[];
  button?: { label: string; url: string };
  code?: string;
  /** Bullet list (admin alerts). Already-escaped HTML. */
  items?: { html: string; text: string }[];
  /** Small print under the action. */
  note?: string[];
};

export type RenderedEmail = { subject: string; html: string; text: string };

const stripTags = (s: string) =>
  s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

export function renderLayout(locale: EmailLocale, siteUrl: string, c: EmailContent): RenderedEmail {
  const rtl = locale === 'ar';
  const dir = rtl ? 'rtl' : 'ltr';
  const align = rtl ? 'right' : 'left';
  const font = FONT[locale];
  const lh = rtl ? '1.8' : '1.6';
  const brand = rtl ? 'ڤينوم' : 'VINOM AI';
  const tagline = rtl ? 'خلّي فكرتك تتحرك' : 'Make it move.';
  let host = siteUrl;
  try {
    host = new URL(siteUrl).host;
  } catch {
    /* keep as is */
  }
  const footer = rtl
    ? `وصلك هذا البريد بسبب إجراء على حسابك في ${escapeHtml(host)}.`
    : `You're getting this because of an action on your account at ${escapeHtml(host)}.`;

  const p = (html: string, color: string = C.text, size = 16, extra = '') =>
    `<p style="margin:0 0 16px;font-family:${font};font-size:${size}px;line-height:${lh};color:${color};text-align:${align};${extra}">${html}</p>`;

  const button = c.button
    ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 24px;${rtl ? 'margin-left:auto;' : ''}"><tr>
<td bgcolor="${C.ember}" style="border-radius:12px;">
<a href="${escapeHtml(c.button.url)}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:${font};font-size:16px;font-weight:700;color:${C.onEmber};text-decoration:none;border-radius:12px;">${escapeHtml(c.button.label)}</a>
</td></tr></table>
${p(`${rtl ? 'لو الزر ما اشتغل، انسخ هذا الرابط:' : "Button not working? Paste this link into your browser:"}<br><a href="${escapeHtml(c.button.url)}" style="color:${C.emberInk};word-break:break-all;" dir="ltr">${escapeHtml(c.button.url)}</a>`, C.muted, 13)}`
    : '';

  const code = c.code
    ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 24px;${rtl ? 'margin-left:auto;' : ''}"><tr>
<td bgcolor="${C.well}" style="border:1px solid ${C.line};border-radius:12px;padding:14px 24px;font-family:${FONT.mono};font-size:28px;font-weight:700;letter-spacing:6px;color:${C.text};" dir="ltr">${escapeHtml(c.code)}</td>
</tr></table>`
    : '';

  const items = c.items?.length
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px;">${c.items
        .map((i) => `<tr><td style="padding:10px 0;border-top:1px solid ${C.line};font-family:${font};font-size:15px;line-height:${lh};color:${C.text};text-align:${align};">${i.html}</td></tr>`)
        .join('')}</table>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(c.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${C.ground};" dir="${dir}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(c.preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${C.ground}" style="background:${C.ground};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;" dir="${dir}">
<tr><td style="padding:0 4px 20px;text-align:${align};">
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="${rtl ? 'margin-left:auto;' : ''}"><tr>
<td style="vertical-align:middle;"><img src="${escapeHtml(siteUrl)}/brand/vinom-mark-1024.png" width="40" height="40" alt="" style="display:block;border:0;border-radius:10px;"></td>
<td style="vertical-align:middle;padding-${rtl ? 'right' : 'left'}:12px;font-family:${rtl ? FONT.ar : "Unbounded, 'Arial Black', Arial, sans-serif"};font-size:18px;font-weight:800;letter-spacing:${rtl ? '0' : '0.04em'};color:${C.text};">${brand}</td>
</tr></table>
</td></tr>
<tr><td bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.line};border-radius:20px;padding:32px 28px;">
<h1 style="margin:0 0 20px;font-family:${rtl ? FONT.ar : font};font-size:24px;line-height:1.3;font-weight:700;color:${C.text};text-align:${align};">${escapeHtml(c.heading)}</h1>
${c.paragraphs.map((x) => p(x)).join('\n')}
${items}${code}${button}
${(c.note ?? []).map((x) => p(x, C.muted, 13)).join('\n')}
</td></tr>
<tr><td style="padding:20px 4px 0;">
${p(`<b style="color:${C.text};">${brand}</b> · ${tagline}`, C.muted, 13, 'margin:0 0 6px;')}
${p(footer, C.muted, 12, 'margin:0;')}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    c.heading,
    '',
    ...c.paragraphs.map(stripTags).flatMap((x) => [x, '']),
    ...(c.items ?? []).map((i) => `- ${i.text}`),
    ...(c.items?.length ? [''] : []),
    ...(c.code ? [c.code, ''] : []),
    ...(c.button ? [`${c.button.label}: ${c.button.url}`, ''] : []),
    ...(c.note ?? []).map(stripTags).flatMap((x) => [x, '']),
    '--',
    `${brand} · ${tagline}`,
    stripTags(footer),
  ].join('\n');

  return { subject: c.subject, html, text };
}

// ---------------------------------------------------------------------------------------- auth emails

export type AuthEmailKind =
  | 'signup'
  | 'invite'
  | 'magiclink'
  | 'recovery'
  | 'email_change_current'
  | 'email_change_new'
  | 'reauthentication'
  | 'password_changed_notification'
  | 'email_changed_notification'
  | 'phone_changed_notification'
  | 'identity_linked_notification'
  | 'identity_unlinked_notification'
  | 'mfa_factor_enrolled_notification'
  | 'mfa_factor_unenrolled_notification';

export type AuthEmailVars = {
  name?: string;
  email: string;
  newEmail?: string;
  oldEmail?: string;
  /** Link to our callback (confirm/reset/change) or to the security settings (notices). */
  url?: string;
  code?: string;
  provider?: string;
};

const hi = (l: EmailLocale, name?: string) =>
  l === 'ar' ? (name ? `أهلاً ${escapeHtml(name)}،` : 'أهلاً،') : name ? `Hi ${escapeHtml(name)},` : 'Hi,';
const b = (s: string) => `<b>${escapeHtml(s)}</b>`;
const ltr = (s: string) => `<span dir="ltr">${b(s)}</span>`;

const ONCE = {
  en: 'This link works once and expires soon. If you didn’t ask for it, you can ignore this email.',
  ar: 'الرابط يعمل مرة واحدة وتنتهي صلاحيته قريباً. إذا لم تطلبه، تجاهل هذا البريد.',
};
const NOT_YOU = {
  en: 'If this wasn’t you, reset your password now and turn on two-factor authentication.',
  ar: 'إذا لم تكن أنت، غيّر كلمة المرور الآن وفعّل التحقق بخطوتين.',
};
const REVIEW = { en: 'Review security', ar: 'راجع الأمان' };

function notice(l: EmailLocale, v: AuthEmailVars, subject: { en: string; ar: string }, line: { en: string; ar: string }): EmailContent {
  return {
    subject: subject[l],
    preheader: stripTags(line[l]),
    heading: subject[l],
    paragraphs: [hi(l, v.name), line[l]],
    button: v.url ? { label: REVIEW[l], url: v.url } : undefined,
    note: [NOT_YOU[l]],
  };
}

export function authEmailContent(kind: AuthEmailKind, l: EmailLocale, v: AuthEmailVars): EmailContent {
  const ar = l === 'ar';
  switch (kind) {
    case 'signup':
      return {
        subject: ar ? 'أكّد بريدك في ڤينوم' : 'Confirm your email for VINOM AI',
        preheader: ar ? 'خطوة واحدة وتبدأ تصنع.' : 'One tap and you’re in.',
        heading: ar ? 'أكّد بريدك الإلكتروني' : 'Confirm your email',
        paragraphs: [
          hi(l, v.name),
          ar
            ? `اضغط الزر لتأكيد ${ltr(v.email)} وابدأ تصنع صورك وفيديوهاتك.`
            : `Tap the button to confirm ${b(v.email)} and start making images and video.`,
        ],
        button: { label: ar ? 'تأكيد البريد' : 'Confirm email', url: v.url ?? '' },
        note: [ONCE[l]],
      };
    case 'invite':
      return {
        subject: ar ? 'دعوة للانضمام إلى ڤينوم' : 'You’re invited to VINOM AI',
        preheader: ar ? 'اقبل الدعوة وأنشئ حسابك.' : 'Accept and set up your account.',
        heading: ar ? 'وصلتك دعوة' : 'You’re invited',
        paragraphs: [hi(l, v.name), ar ? 'تمت دعوتك لإنشاء حساب في ڤينوم. اضغط الزر لقبول الدعوة.' : 'You’ve been invited to create a VINOM AI account. Tap the button to accept.'],
        button: { label: ar ? 'قبول الدعوة' : 'Accept invite', url: v.url ?? '' },
        note: [ONCE[l]],
      };
    case 'magiclink':
      return {
        subject: ar ? 'رابط الدخول إلى ڤينوم' : 'Your VINOM AI sign-in link',
        preheader: ar ? 'ادخل بضغطة واحدة.' : 'Sign in with one tap.',
        heading: ar ? 'رابط الدخول' : 'Your sign-in link',
        paragraphs: [hi(l, v.name), ar ? 'اضغط الزر للدخول إلى حسابك.' : 'Tap the button to sign in to your account.'],
        button: { label: ar ? 'تسجيل الدخول' : 'Sign in', url: v.url ?? '' },
        note: [ONCE[l]],
      };
    case 'recovery':
      return {
        subject: ar ? 'إعادة تعيين كلمة المرور في ڤينوم' : 'Reset your VINOM AI password',
        preheader: ar ? 'اختر كلمة مرور جديدة.' : 'Choose a new password.',
        heading: ar ? 'إعادة تعيين كلمة المرور' : 'Reset your password',
        paragraphs: [
          hi(l, v.name),
          ar
            ? `وصلنا طلب لإعادة تعيين كلمة مرور الحساب ${ltr(v.email)}. اضغط الزر لاختيار كلمة مرور جديدة.`
            : `We got a request to reset the password for ${b(v.email)}. Tap the button to choose a new one.`,
        ],
        button: { label: ar ? 'اختيار كلمة مرور جديدة' : 'Choose a new password', url: v.url ?? '' },
        note: [ONCE[l], ar ? 'كلمة مرورك الحالية تبقى كما هي حتى تختار واحدة جديدة.' : 'Your current password stays the same until you choose a new one.'],
      };
    case 'email_change_current':
      return {
        subject: ar ? 'تأكيد تغيير بريد حسابك في ڤينوم' : 'Approve your VINOM AI email change',
        preheader: ar ? 'طلب تغيير البريد يحتاج موافقتك.' : 'An email change needs your approval.',
        heading: ar ? 'وافق على تغيير البريد' : 'Approve the email change',
        paragraphs: [
          hi(l, v.name),
          ar
            ? `طُلب تغيير بريد حسابك من ${ltr(v.email)} إلى ${ltr(v.newEmail ?? '')}. اضغط الزر للموافقة.`
            : `Someone asked to change your account email from ${b(v.email)} to ${b(v.newEmail ?? '')}. Tap the button to approve it.`,
          ar ? 'أرسلنا رابطاً آخر إلى البريد الجديد، ولن يتغيّر البريد إلا بعد تأكيد الرابطين.' : 'We’ve sent another link to the new address. The change only happens once both are confirmed.',
        ],
        button: { label: ar ? 'الموافقة على التغيير' : 'Approve change', url: v.url ?? '' },
        note: [NOT_YOU[l]],
      };
    case 'email_change_new':
      return {
        subject: ar ? 'أكّد بريدك الجديد في ڤينوم' : 'Confirm your new VINOM AI email',
        preheader: ar ? 'آخر خطوة لتغيير بريدك.' : 'Last step to change your email.',
        heading: ar ? 'أكّد بريدك الجديد' : 'Confirm your new email',
        paragraphs: [
          hi(l, v.name),
          ar
            ? `اضغط الزر لاعتماد ${ltr(v.newEmail ?? v.email)} بريداً جديداً لحسابك في ڤينوم.`
            : `Tap the button to make ${b(v.newEmail ?? v.email)} the new email for your VINOM AI account.`,
        ],
        button: { label: ar ? 'تأكيد البريد الجديد' : 'Confirm new email', url: v.url ?? '' },
        note: [ONCE[l]],
      };
    case 'reauthentication':
      return {
        subject: ar ? `رمز التحقق: ${v.code ?? ''}` : `Your verification code: ${v.code ?? ''}`,
        preheader: ar ? 'أدخل الرمز للمتابعة.' : 'Enter the code to continue.',
        heading: ar ? 'رمز التحقق' : 'Your verification code',
        paragraphs: [hi(l, v.name), ar ? 'أدخل هذا الرمز للمتابعة:' : 'Enter this code to continue:'],
        code: v.code,
        note: [ar ? 'الرمز صالح لفترة قصيرة. لا تشاركه مع أحد.' : 'The code is valid for a short time. Don’t share it with anyone.'],
      };
    case 'password_changed_notification':
      return notice(l, v, { en: 'Your password was changed', ar: 'تم تغيير كلمة المرور' }, {
        en: `The password for ${b(v.email)} was just changed.`,
        ar: `تم تغيير كلمة مرور الحساب ${ltr(v.email)} الآن.`,
      });
    case 'email_changed_notification':
      return notice(l, v, { en: 'Your account email was changed', ar: 'تم تغيير بريد حسابك' }, {
        en: `Your account email changed from ${b(v.oldEmail ?? v.email)} to ${b(v.newEmail ?? v.email)}.`,
        ar: `تغيّر بريد حسابك من ${ltr(v.oldEmail ?? v.email)} إلى ${ltr(v.newEmail ?? v.email)}.`,
      });
    case 'phone_changed_notification':
      return notice(l, v, { en: 'Your phone number was changed', ar: 'تم تغيير رقم الهاتف' }, {
        en: 'The phone number on your account was just changed.',
        ar: 'تم تغيير رقم الهاتف في حسابك الآن.',
      });
    case 'identity_linked_notification':
      return notice(l, v, { en: 'A sign-in method was added', ar: 'تمت إضافة طريقة دخول' }, {
        en: `${b(v.provider || 'A new provider')} can now be used to sign in to your account.`,
        ar: `أصبح بالإمكان الدخول إلى حسابك عبر ${b(v.provider || 'مزوّد جديد')}.`,
      });
    case 'identity_unlinked_notification':
      return notice(l, v, { en: 'A sign-in method was removed', ar: 'تمت إزالة طريقة دخول' }, {
        en: `${b(v.provider || 'A provider')} was removed from your account’s sign-in methods.`,
        ar: `تمت إزالة ${b(v.provider || 'مزوّد')} من طرق الدخول إلى حسابك.`,
      });
    case 'mfa_factor_enrolled_notification':
      return notice(l, v, { en: 'Two-factor authentication is on', ar: 'تم تفعيل التحقق بخطوتين' }, {
        en: 'An authenticator app was added to your account. You’ll need a code from it when you sign in.',
        ar: 'تمت إضافة تطبيق مصادقة إلى حسابك. ستحتاج رمزاً منه عند الدخول.',
      });
    case 'mfa_factor_unenrolled_notification':
      return notice(l, v, { en: 'Two-factor authentication is off', ar: 'تم إيقاف التحقق بخطوتين' }, {
        en: 'The authenticator app was removed from your account. Signing in now needs only your password.',
        ar: 'تمت إزالة تطبيق المصادقة من حسابك. الدخول الآن يحتاج كلمة المرور فقط.',
      });
  }
}

// ---------------------------------------------------------------------------------------- admin alerts

export type AlertForEmail = { kind: string; severity: string; title: string; created_at: string };

export function adminAlertContent(l: EmailLocale, alerts: AlertForEmail[], adminUrl: string): EmailContent {
  const ar = l === 'ar';
  const critical = alerts.some((a) => a.severity === 'critical');
  const n = alerts.length;
  const sev = (s: string) =>
    s === 'critical'
      ? `<b style="color:${C.danger};">${ar ? 'حرج' : 'Critical'}</b>`
      : s === 'warning'
        ? `<b style="color:${C.warning};">${ar ? 'تحذير' : 'Warning'}</b>`
        : `<b>${ar ? 'معلومة' : 'Info'}</b>`;
  const sevText = (s: string) => (s === 'critical' ? (ar ? 'حرج' : 'Critical') : s === 'warning' ? (ar ? 'تحذير' : 'Warning') : ar ? 'معلومة' : 'Info');
  const when = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
  };
  const heading = ar ? (n === 1 ? 'تنبيه جديد في لوحة الإدارة' : `${n} تنبيهات جديدة في لوحة الإدارة`) : n === 1 ? 'New admin alert' : `${n} new admin alerts`;
  return {
    subject: `${critical ? (ar ? '[حرج] ' : '[Critical] ') : ''}${heading}${n === 1 ? ` · ${alerts[0].title}` : ''}`.slice(0, 200),
    preheader: alerts.map((a) => a.title).join(' · ').slice(0, 140),
    heading,
    paragraphs: [ar ? 'هذه التنبيهات تحتاج انتباهك:' : 'These need your attention:'],
    items: alerts.map((a) => ({
      html: `${sev(a.severity)} · ${escapeHtml(a.title)}<br><span style="color:${C.muted};font-size:13px;" dir="ltr">${escapeHtml(a.kind)} · ${escapeHtml(when(a.created_at))}</span>`,
      text: `${sevText(a.severity)} · ${a.title} (${a.kind}, ${when(a.created_at)})`,
    })),
    button: { label: ar ? 'افتح لوحة الإدارة' : 'Open the admin', url: adminUrl },
    note: [ar ? 'تصلك هذه الرسالة لأنك مدير في ڤينوم. التنبيه يُرسل مرة واحدة فقط.' : 'You get this because you’re a VINOM AI admin. Each alert is emailed once.'],
  };
}
