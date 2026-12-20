import 'server-only';
import { COMPANY, COMPANY_LINE, LEGAL_PATHS, REGISTERED_OFFICE_LINES } from '@/config/company';

/**
 * The one VINOM email layout, Arabic and English. Every email we send (auth, billing, admin) goes
 * through renderLayout so they all look and read the same.
 *
 * Built for the hard clients: table layout, inline styles, a fixed 600px ghost table and a VML button
 * for Outlook's Word engine, `color-scheme` + a prefers-color-scheme block for Apple Mail / iOS, and
 * [data-ogsc]/[data-ogsb] rules for Outlook.com's dark mode. The header band is ink in both themes and
 * the logo sits on a bone chip, so it shows whatever the client does to colours. Every value from the
 * outside (names, emails, alert titles) is HTML-escaped by the content builders.
 *
 * Footer (same on every email): a short reason line, Terms · Privacy · support address, and the
 * company line word for word from config/company.ts. Unsubscribe appears only on marketing emails.
 */

export type EmailLocale = 'en' | 'ar';

/** Light theme ("Bone"). */
const C = {
  ground: '#F3EFE6', // bone
  card: '#FFFFFF', // surface-1 (light)
  well: '#F6F3EC', // ink (light)
  line: '#D9D2C5', // line (light)
  text: '#0B0A0F', // text (light)
  muted: '#5E5866', // text-muted (light)
  ember: '#FF4A1C', // ember
  onEmber: '#0B0A0F', // on-ember
  emberInk: '#C2300A', // ember-ink (light)
  emberSoft: '#FFE3D9', // ember-soft (light)
  ink: '#0B0A0F', // the header band, both themes
  bone: '#F3EFE6', // logo chip + header text, both themes
  warning: '#8A5A00', // warning (light)
  danger: '#B3123E', // danger (light)
} as const;

/** Dark theme ("Night"), applied by the clients that honour prefers-color-scheme or Outlook.com's flags. */
const D = {
  ground: '#0B0A0F',
  card: '#141219',
  well: '#1D1A24',
  line: '#2E2A36',
  text: '#F3EFE6',
  muted: '#A39DAE',
  emberInk: '#FF7A55',
  emberSoft: '#3A1810',
} as const;

const FONT = {
  en: "Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif",
  ar: "'IBM Plex Sans Arabic', Tahoma, 'Segoe UI', Arial, sans-serif",
  display: "Unbounded, 'Arial Black', 'Helvetica Neue', Arial, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace",
};

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export type EmailContent = {
  subject: string;
  /** Short line shown after the subject in the inbox list. */
  preheader: string;
  /** Small ember label above the heading ("Receipt", "Security"). */
  eyebrow?: string;
  heading: string;
  /** Paragraphs. May contain <b>…</b> made by the builders only; outside values are escaped before. */
  paragraphs: string[];
  /** Label/value summary (receipts, reminders). Plain text, escaped here. `ltr` keeps numbers and codes left-to-right. */
  details?: { label: string; value: string; ltr?: boolean }[];
  /** Highlighted box under the summary. Builder HTML like paragraphs. */
  callout?: string;
  /** `fallback: false` hides the "button not working? paste this link" line (default: shown). */
  button?: { label: string; url: string; fallback?: boolean };
  code?: string;
  /** Bullet list (admin alerts, welcome). Already-escaped HTML. */
  items?: { html: string; text: string }[];
  /** Small print under the action. */
  note?: string[];
  /** Overrides the footer's one-line "why you got this". Plain text. */
  reason?: string;
  /** Marketing emails only: adds the unsubscribe link and the List-Unsubscribe header. Never on account or billing emails. */
  marketing?: { unsubscribeUrl: string; /** the URL also accepts RFC 8058 one-click POSTs */ oneClick?: boolean };
};

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
  /** Extra mail headers (List-Unsubscribe on marketing emails). Pass straight to sendEmail. */
  headers?: Record<string, string>;
};

const stripTags = (s: string) =>
  s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/**
 * The company line, word for word. In Arabic the Latin street address is wrapped left-to-right so the
 * bidi algorithm doesn't flip "71-75" into "75-71"; the visible text is unchanged.
 */
const companyLineHtml = (locale: EmailLocale) => {
  const line = escapeHtml(COMPANY_LINE[locale]);
  if (locale !== 'ar' || !REGISTERED_OFFICE_LINES) return line;
  const address = escapeHtml(REGISTERED_OFFICE_LINES);
  return line.replace(address, `<span dir="ltr" style="unicode-bidi:embed;">${address}</span>`);
};

/** Fixed width for the Outlook (VML) button: Word can't size it to the text. */
const vmlWidth = (label: string) => Math.min(520, Math.max(200, Math.round(label.length * 9.5) + 72));

/** Resets + mobile. Kept apart from the dark-mode rules: Gmail drops a whole <style> block it can't parse. */
const STYLE = `
body{margin:0;padding:0;width:100% !important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
table,td{mso-table-lspace:0pt;mso-table-rspace:0pt;border-collapse:collapse;}
img{border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic;}
a{text-decoration:none;}
u + #body a{color:inherit;text-decoration:none;font-size:inherit;font-family:inherit;font-weight:inherit;line-height:inherit;}
@media only screen and (max-width:520px){
.v-wrap{padding:12px 8px 24px !important;}
.v-pad{padding:28px 22px 24px !important;}
.v-headpad{padding:16px 22px !important;}
.v-foot{padding:24px 14px 0 !important;}
.v-h1{font-size:23px !important;line-height:1.3 !important;}
.v-tag{display:none !important;}
.v-btn-a{display:block !important;text-align:center !important;}
.v-btn-t{width:100% !important;}
.v-dpad{padding:4px 16px !important;}
}
`;

/** Dark mode (Apple Mail, iOS, Outlook apps via prefers-color-scheme; Outlook.com via data-ogsc/ogsb). */
const STYLE_DARK = `
:root{color-scheme:light dark;supported-color-schemes:light dark;}
a[x-apple-data-detectors]{color:inherit !important;text-decoration:none !important;font-size:inherit !important;font-family:inherit !important;font-weight:inherit !important;line-height:inherit !important;}
@media (prefers-color-scheme:dark){
.v-ground{background-color:${D.ground} !important;}
.v-card{background-color:${D.card} !important;border-color:${D.line} !important;}
.v-well{background-color:${D.well} !important;border-color:${D.line} !important;}
.v-line{border-color:${D.line} !important;}
.v-text{color:${D.text} !important;}
.v-muted{color:${D.muted} !important;}
.v-link{color:${D.emberInk} !important;}
.v-eyebrow{color:${D.emberInk} !important;}
.v-callout{background-color:${D.emberSoft} !important;color:${D.text} !important;}
}
[data-ogsb] .v-ground{background-color:${D.ground} !important;}
[data-ogsb] .v-card{background-color:${D.card} !important;}
[data-ogsb] .v-well{background-color:${D.well} !important;}
[data-ogsb] .v-callout{background-color:${D.emberSoft} !important;}
[data-ogsb] .v-head{background-color:${C.ink} !important;}
[data-ogsb] .v-chip{background-color:${C.bone} !important;}
[data-ogsb] .v-btn-td{background-color:${C.ember} !important;}
[data-ogsc] .v-text{color:${D.text} !important;}
[data-ogsc] .v-muted{color:${D.muted} !important;}
[data-ogsc] .v-link,[data-ogsc] .v-eyebrow{color:${D.emberInk} !important;}
[data-ogsc] .v-callout{color:${D.text} !important;}
[data-ogsc] .v-btn-a{color:${C.onEmber} !important;}
[data-ogsc] .v-wordmark{color:${C.bone} !important;}
`;

export function renderLayout(locale: EmailLocale, siteUrl: string, c: EmailContent): RenderedEmail {
  const rtl = locale === 'ar';
  const dir = rtl ? 'rtl' : 'ltr';
  const align = rtl ? 'right' : 'left';
  const end = rtl ? 'left' : 'right';
  const font = FONT[locale];
  const lh = rtl ? '1.8' : '1.6';
  const site = siteUrl.replace(/\/+$/, '');
  const tagline = rtl ? 'خلّي فكرتك تتحرك' : 'Make it move.';
  const support = COMPANY.email.support;
  const termsUrl = `${site}/${locale}${LEGAL_PATHS.terms}`;
  const privacyUrl = `${site}/${locale}${LEGAL_PATHS.privacy}`;
  const reason =
    c.reason ??
    (c.marketing
      ? rtl
        ? 'وصلتك هذه الرسالة لأنك اشتركت في أخبار ڤينوم.'
        : 'You’re getting this because you signed up for news from VINOM.'
      : rtl
        ? 'هذه رسالة خدمة تخص حسابك في ڤينوم.'
        : 'This is a service email about your VINOM account.');
  const L = rtl
    ? { terms: 'الشروط', privacy: 'الخصوصية', unsubscribe: 'إلغاء الاشتراك', fallback: 'لو الزر ما اشتغل، انسخ هذا الرابط في المتصفح:' }
    : { terms: 'Terms', privacy: 'Privacy', unsubscribe: 'Unsubscribe', fallback: 'Button not working? Paste this link into your browser:' };

  const p = (html: string, cls: 'v-text' | 'v-muted' = 'v-text', size = 16, extra = '') =>
    `<p class="${cls}" style="margin:0 0 16px;font-family:${font};font-size:${size}px;line-height:${lh};color:${cls === 'v-text' ? C.text : C.muted};text-align:${align};${extra}">${html}</p>`;
  const link = (url: string, label: string, extra = '') =>
    `<a href="${escapeHtml(url)}" target="_blank" class="v-link" style="color:${C.emberInk};text-decoration:underline;${extra}">${label}</a>`;

  const eyebrow = c.eyebrow
    ? `<p class="v-eyebrow" style="margin:0 0 10px;font-family:${font};font-size:${rtl ? '13px' : '12px'};line-height:1.4;font-weight:700;color:${C.emberInk};text-align:${align};${rtl ? '' : 'letter-spacing:0.12em;text-transform:uppercase;'}">${escapeHtml(c.eyebrow)}</p>`
    : '';

  const details = c.details?.length
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="v-well" bgcolor="${C.well}" style="width:100%;background-color:${C.well};border:1px solid ${C.line};border-radius:14px;border-collapse:separate;margin:4px 0 24px;">
<tr><td class="v-dpad" style="padding:6px 22px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" dir="${dir}">
${c.details
  .map(
    (d, i) => `<tr>
<td class="v-muted${i ? ' v-line' : ''}" align="${align}" valign="top" style="padding:12px 0;${i ? `border-top:1px solid ${C.line};` : ''}font-family:${font};font-size:14px;line-height:1.5;color:${C.muted};text-align:${align};">${escapeHtml(d.label)}</td>
<td class="v-text${i ? ' v-line' : ''}" align="${end}" valign="top" style="padding:12px 0;padding-${rtl ? 'right' : 'left'}:12px;${i ? `border-top:1px solid ${C.line};` : ''}font-family:${font};font-size:15px;line-height:1.5;font-weight:700;color:${C.text};text-align:${end};">${d.ltr ? `<span dir="ltr" style="unicode-bidi:embed;">${escapeHtml(d.value)}</span>` : escapeHtml(d.value)}</td>
</tr>`,
  )
  .join('\n')}
</table>
</td></tr></table>`
    : '';

  const callout = c.callout
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;margin:0 0 24px;">
<tr><td class="v-callout" bgcolor="${C.emberSoft}" style="background-color:${C.emberSoft};border-${rtl ? 'right' : 'left'}:4px solid ${C.ember};border-radius:${rtl ? '12px 0 0 12px' : '0 12px 12px 0'};padding:16px 20px;font-family:${font};font-size:15px;line-height:${lh};color:${C.text};text-align:${align};">${c.callout}</td></tr>
</table>`
    : '';

  const items = c.items?.length
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;margin:0 0 20px;" dir="${dir}">${c.items
        .map(
          (i) => `<tr>
<td width="22" valign="top" style="width:22px;padding:13px 0 0;font-size:0;line-height:0;" align="${align}"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="${C.ember}" width="8" height="8" style="width:8px;height:8px;background-color:${C.ember};border-radius:4px;font-size:0;line-height:0;">&nbsp;</td></tr></table></td>
<td class="v-text" style="padding:6px 0;font-family:${font};font-size:15px;line-height:${lh};color:${C.text};text-align:${align};">${i.html}</td>
</tr>`,
        )
        .join('')}</table>`
    : '';

  const code = c.code
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;margin:8px 0 24px;"><tr><td align="${align}">
<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
<td class="v-well v-text" bgcolor="${C.well}" style="background-color:${C.well};border:1px solid ${C.line};border-radius:12px;padding:14px 26px;font-family:${FONT.mono};font-size:30px;font-weight:700;letter-spacing:8px;color:${C.text};" dir="ltr">${escapeHtml(c.code)}</td>
</tr></table>
</td></tr></table>`
    : '';

  let button = '';
  if (c.button) {
    const url = escapeHtml(c.button.url);
    const label = escapeHtml(c.button.label);
    const btnFont = rtl ? 'Tahoma, Arial, sans-serif' : 'Arial, sans-serif';
    button = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;margin:8px 0 24px;"><tr><td align="${align}">
<!--[if mso]>
<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${url}" style="height:50px;v-text-anchor:middle;width:${vmlWidth(c.button.label)}px;" arcsize="24%" stroke="f" fillcolor="${C.ember}">
<w:anchorlock/>
<center style="color:${C.onEmber};font-family:${btnFont};font-size:16px;font-weight:bold;">${label}</center>
</v:roundrect>
<![endif]-->
<!--[if !mso]><!-->
<table role="presentation" cellspacing="0" cellpadding="0" border="0" class="v-btn-t"><tr>
<td class="v-btn-td" align="center" bgcolor="${C.ember}" style="background-color:${C.ember};border-radius:12px;">
<a href="${url}" target="_blank" class="v-btn-a" style="display:inline-block;padding:15px 32px;font-family:${font};font-size:16px;line-height:20px;font-weight:700;color:${C.onEmber};text-decoration:none;border-radius:12px;">${label}</a>
</td></tr></table>
<!--<![endif]-->
</td></tr></table>
${c.button.fallback === false ? '' : p(`${L.fallback}<br>${link(c.button.url, escapeHtml(c.button.url), 'word-break:break-all;')}`.replace('<a ', '<a dir="ltr" '), 'v-muted', 13)}`;
  }

  const sep = `<span class="v-muted" style="color:${C.muted};">&nbsp;&middot;&nbsp;</span>`;
  const footLinks = [
    link(termsUrl, L.terms),
    link(privacyUrl, L.privacy),
    link(`mailto:${support}`, `<span dir="ltr">${escapeHtml(support)}</span>`),
    ...(c.marketing ? [link(c.marketing.unsubscribeUrl, L.unsubscribe)] : []),
  ].join(sep);

  const fp = (html: string, size: number, extra = '') =>
    `<p class="v-muted" style="margin:0 0 10px;font-family:${font};font-size:${size}px;line-height:1.6;color:${C.muted};text-align:${align};${extra}">${html}</p>`;

  // Keeps the body text out of the inbox preview after the preheader.
  const previewPad = '&#847;&zwnj;&nbsp;'.repeat(60);

  const html = `<!DOCTYPE html>
<html lang="${locale}" dir="${dir}" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(c.subject)}</title>
<!--[if mso]>
<noscript><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
<style>body,table,td,p,a,h1,span{font-family:${rtl ? 'Tahoma, Arial' : 'Arial'}, sans-serif !important;}</style>
<![endif]-->
<style>${STYLE}</style>
<style>${STYLE_DARK}</style>
</head>
<body id="body" class="v-ground" dir="${dir}" style="margin:0;padding:0;background-color:${C.ground};">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escapeHtml(c.preheader)}${previewPad}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="v-ground" bgcolor="${C.ground}" style="width:100%;background-color:${C.ground};" dir="${dir}">
<tr><td align="center" class="v-wrap" style="padding:32px 16px 40px;">
<!--[if mso]><table role="presentation" width="600" align="center" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" align="center" style="width:100%;max-width:600px;" dir="${dir}">
<tr><td>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="v-card" bgcolor="${C.card}" style="width:100%;background-color:${C.card};border:1px solid ${C.line};border-radius:20px;border-collapse:separate;" dir="${dir}">
<tr><td class="v-head v-headpad" bgcolor="${C.ink}" style="background-color:${C.ink};border-radius:19px 19px 0 0;padding:18px 32px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" dir="${dir}"><tr>
<td align="${align}" valign="middle">
<table role="presentation" cellspacing="0" cellpadding="0" border="0" dir="${dir}"><tr>
<td class="v-chip" bgcolor="${C.bone}" valign="middle" style="background-color:${C.bone};border-radius:12px;padding:5px;"><img src="${escapeHtml(site)}/brand/vinom-mark-1024.png" width="32" height="32" alt="VINOM" style="display:block;width:32px;height:32px;border:0;border-radius:8px;font-family:Arial,sans-serif;font-size:9px;font-weight:700;color:${C.ink};"></td>
<td valign="middle" class="v-wordmark" style="padding-${rtl ? 'right' : 'left'}:12px;font-family:${FONT.display};font-size:19px;line-height:24px;font-weight:800;letter-spacing:0.08em;color:${C.bone};" dir="ltr">VINOM</td>
</tr></table>
</td>
<td align="${end}" valign="middle" class="v-tag" style="font-family:${font};font-size:13px;line-height:20px;color:${D.muted};text-align:${end};">${tagline}</td>
</tr></table>
</td></tr>
<tr><td bgcolor="${C.ember}" height="3" style="height:3px;background-color:${C.ember};font-size:0;line-height:0;mso-line-height-rule:exactly;">&nbsp;</td></tr>
<tr><td class="v-pad" style="padding:40px 36px 32px;" align="${align}">
${eyebrow}<h1 class="v-text v-h1" style="margin:0 0 20px;font-family:${font};font-size:26px;line-height:1.3;font-weight:700;color:${C.text};text-align:${align};">${escapeHtml(c.heading)}</h1>
${c.paragraphs.map((x) => p(x)).join('\n')}
${details}${callout}${items}${code}${button}
${(c.note ?? []).map((x) => p(x, 'v-muted', 13)).join('\n')}
</td></tr>
</table>
</td></tr>
<tr><td class="v-foot" style="padding:28px 24px 0;" align="${align}">
${fp(`<b class="v-text" style="color:${C.text};font-family:${FONT.display};letter-spacing:0.08em;" dir="ltr">VINOM</b>${sep}${tagline}`, 13)}
${fp(escapeHtml(reason), 13)}
${fp(footLinks, 13, 'margin:0 0 14px;')}
${fp(companyLineHtml(locale), 11, 'margin:0;line-height:1.7;')}
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;

  const text = [
    c.heading,
    '',
    ...c.paragraphs.map(stripTags).flatMap((x) => [x, '']),
    ...(c.details ?? []).map((d) => `${d.label}: ${d.value}`),
    ...(c.details?.length ? [''] : []),
    ...(c.callout ? [stripTags(c.callout), ''] : []),
    ...(c.items ?? []).map((i) => `- ${i.text}`),
    ...(c.items?.length ? [''] : []),
    ...(c.code ? [c.code, ''] : []),
    ...(c.button ? [`${c.button.label}: ${c.button.url}`, ''] : []),
    ...(c.note ?? []).map(stripTags).flatMap((x) => [x, '']),
    '--',
    `VINOM · ${tagline}`,
    reason,
    `${L.terms}: ${termsUrl}`,
    `${L.privacy}: ${privacyUrl}`,
    `${rtl ? 'الدعم' : 'Support'}: ${support}`,
    ...(c.marketing ? [`${L.unsubscribe}: ${c.marketing.unsubscribeUrl}`] : []),
    '',
    COMPANY_LINE[locale],
  ].join('\n');

  const headers = c.marketing
    ? {
        'List-Unsubscribe': `<${c.marketing.unsubscribeUrl}>`,
        ...(c.marketing.oneClick ? { 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : {}),
      }
    : undefined;

  return { subject: c.subject, html, text, ...(headers ? { headers } : {}) };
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

const SECURITY_KINDS = new Set<AuthEmailKind>(['recovery', 'reauthentication']);

export function authEmailContent(kind: AuthEmailKind, l: EmailLocale, v: AuthEmailVars): EmailContent {
  const c = authEmailBody(kind, l, v);
  const security = SECURITY_KINDS.has(kind) || kind.endsWith('_notification');
  return { eyebrow: security ? (l === 'ar' ? 'أمان الحساب' : 'Account security') : l === 'ar' ? 'حسابك' : 'Your account', ...c };
}

function authEmailBody(kind: AuthEmailKind, l: EmailLocale, v: AuthEmailVars): EmailContent {
  const ar = l === 'ar';
  switch (kind) {
    case 'signup':
      return {
        subject: ar ? 'أكّد بريدك في ڤينوم' : 'Confirm your email for VINOM',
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
        subject: ar ? 'دعوة للانضمام إلى ڤينوم' : 'You’re invited to VINOM',
        preheader: ar ? 'اقبل الدعوة وأنشئ حسابك.' : 'Accept and set up your account.',
        heading: ar ? 'وصلتك دعوة' : 'You’re invited',
        paragraphs: [hi(l, v.name), ar ? 'تمت دعوتك لإنشاء حساب في ڤينوم. اضغط الزر لقبول الدعوة.' : 'You’ve been invited to create a VINOM account. Tap the button to accept.'],
        button: { label: ar ? 'قبول الدعوة' : 'Accept invite', url: v.url ?? '' },
        note: [ONCE[l]],
      };
    case 'magiclink':
      return {
        subject: ar ? 'رابط الدخول إلى ڤينوم' : 'Your VINOM sign-in link',
        preheader: ar ? 'ادخل بضغطة واحدة.' : 'Sign in with one tap.',
        heading: ar ? 'رابط الدخول' : 'Your sign-in link',
        paragraphs: [hi(l, v.name), ar ? 'اضغط الزر للدخول إلى حسابك.' : 'Tap the button to sign in to your account.'],
        button: { label: ar ? 'تسجيل الدخول' : 'Sign in', url: v.url ?? '' },
        note: [ONCE[l]],
      };
    case 'recovery':
      return {
        subject: ar ? 'إعادة تعيين كلمة المرور في ڤينوم' : 'Reset your VINOM password',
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
        subject: ar ? 'تأكيد تغيير بريد حسابك في ڤينوم' : 'Approve your VINOM email change',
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
        subject: ar ? 'أكّد بريدك الجديد في ڤينوم' : 'Confirm your new VINOM email',
        preheader: ar ? 'آخر خطوة لتغيير بريدك.' : 'Last step to change your email.',
        heading: ar ? 'أكّد بريدك الجديد' : 'Confirm your new email',
        paragraphs: [
          hi(l, v.name),
          ar
            ? `اضغط الزر لاعتماد ${ltr(v.newEmail ?? v.email)} بريداً جديداً لحسابك في ڤينوم.`
            : `Tap the button to make ${b(v.newEmail ?? v.email)} the new email for your VINOM account.`,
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
    eyebrow: ar ? 'لوحة الإدارة' : 'Admin',
    subject: `${critical ? (ar ? '[حرج] ' : '[Critical] ') : ''}${heading}${n === 1 ? ` · ${alerts[0].title}` : ''}`.slice(0, 200),
    preheader: alerts.map((a) => a.title).join(' · ').slice(0, 140),
    heading,
    paragraphs: [ar ? 'هذه التنبيهات تحتاج انتباهك:' : 'These need your attention:'],
    items: alerts.map((a) => ({
      html: `${sev(a.severity)} · ${escapeHtml(a.title)}<br><span style="color:${C.muted};font-size:13px;" dir="ltr">${escapeHtml(a.kind)} · ${escapeHtml(when(a.created_at))}</span>`,
      text: `${sevText(a.severity)} · ${a.title} (${a.kind}, ${when(a.created_at)})`,
    })),
    button: { label: ar ? 'افتح لوحة الإدارة' : 'Open the admin', url: adminUrl },
    note: [ar ? 'تصلك هذه الرسالة لأنك مدير في ڤينوم. التنبيه يُرسل مرة واحدة فقط.' : 'You get this because you’re a VINOM admin. Each alert is emailed once.'],
  };
}
