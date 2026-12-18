import { z } from 'zod';

/**
 * Settings validation — shared by client forms and /api/settings/** route handlers.
 * Error messages are translation keys under `settings.errors.*`.
 */

export const USERNAME_RE = /^[a-z0-9](?:[a-z0-9._]{1,22}[a-z0-9])$/;
export const RESERVED_USERNAMES = ['admin', 'vinom', 'support', 'help', 'api', 'app', 'settings', 'root', 'staff', 'official', 'explore', 'pricing'];

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'usernameShort')
  .max(24, 'usernameLong')
  .regex(USERNAME_RE, 'usernameChars')
  .refine((u) => !u.includes('..') && !u.includes('__'), 'usernameChars')
  .refine((u) => !RESERVED_USERNAMES.includes(u), 'usernameReserved');

const urlSchema = z
  .string()
  .trim()
  .max(200, 'tooLong')
  .refine((v) => {
    try {
      const u = new URL(v);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'url');

export const linkSchema = z.object({ label: z.string().trim().min(1, 'required').max(30, 'tooLong'), url: urlSchema });

export const profileSchema = z.object({
  displayName: z.string().trim().min(2, 'nameShort').max(50, 'tooLong'),
  username: usernameSchema,
  bio: z.string().trim().max(160, 'bioLong'),
  links: z.array(linkSchema).max(5, 'tooMany'),
  publicProfile: z.boolean(),
});
export type ProfileForm = z.infer<typeof profileSchema>;

/** Avatar is uploaded as a small data URL (client resizes to 256px). */
export const avatarSchema = z
  .string()
  .max(400_000, 'avatarLarge')
  .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, 'avatarType')
  .nullable();

export const emailSchema = z.object({ email: z.string().trim().toLowerCase().email('email').max(200, 'tooLong') });

export const passwordStrength = (pw: string) => {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(4, s) as 0 | 1 | 2 | 3 | 4;
};

export const passwordChangeSchema = z
  .object({
    current: z.string().min(1, 'required').max(200, 'tooLong'),
    next: z.string().min(8, 'passwordShort').max(200, 'tooLong').refine((p) => passwordStrength(p) >= 2, 'passwordWeak'),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { message: 'passwordMismatch', path: ['confirm'] })
  .refine((v) => v.next !== v.current, { message: 'passwordSame', path: ['next'] });
export type PasswordForm = z.infer<typeof passwordChangeSchema>;

export const totpCodeSchema = z.string().regex(/^\d{6}$/, 'code6');

export const COUNTRIES = ['SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'EG', 'JO', 'MA', 'US', 'GB', 'DE', 'FR', 'TR'] as const;
export const billingAddressSchema = z.object({
  name: z.string().trim().min(2, 'nameShort').max(80, 'tooLong'),
  company: z.string().trim().max(80, 'tooLong'),
  line1: z.string().trim().min(3, 'required').max(120, 'tooLong'),
  line2: z.string().trim().max(120, 'tooLong'),
  city: z.string().trim().min(2, 'required').max(60, 'tooLong'),
  postalCode: z.string().trim().max(12, 'tooLong').regex(/^[A-Za-z0-9 -]*$/, 'postal'),
  country: z.enum(COUNTRIES),
  vatId: z.string().trim().toUpperCase().max(20, 'tooLong').regex(/^([A-Z]{0,2}[0-9A-Z]{8,18})?$/, 'vat'),
});
export type BillingAddressForm = z.infer<typeof billingAddressSchema>;

/** What the client sends after (mock) tokenizing a card. The full number / CVC never leave the browser. */
export const paymentMethodSchema = z.object({
  brand: z.enum(['visa', 'mastercard', 'amex', 'mada']),
  last4: z.string().regex(/^\d{4}$/),
  expMonth: z.number().int().min(1).max(12),
  expYear: z.number().int().min(2025).max(2050),
  holder: z.string().trim().min(2).max(80),
  makeDefault: z.boolean().optional(),
});

/** Card form (client only). */
export const luhn = (num: string) => {
  const d = num.replace(/\D/g, '');
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return d.length >= 12 && sum % 10 === 0;
};
export const cardBrand = (num: string): 'visa' | 'mastercard' | 'amex' | 'mada' | null => {
  const d = num.replace(/\D/g, '');
  if (/^(4464|4405|5297|5885|5888|5889|9682|4406|4091|5089|5859|5281|4847|4339|4576|5840|4685|4093|4123)/.test(d)) return 'mada';
  if (/^4/.test(d)) return 'visa';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'mastercard';
  if (/^3[47]/.test(d)) return 'amex';
  return null;
};
export const cardSchema = z
  .object({
    holder: z.string().trim().min(2, 'nameShort').max(80, 'tooLong'),
    number: z.string().refine((v) => luhn(v), 'cardNumber').refine((v) => !!cardBrand(v), 'cardBrand'),
    exp: z.string().regex(/^(0[1-9]|1[0-2])\s?\/\s?(\d{2})$/, 'cardExp'),
    cvc: z.string().regex(/^\d{3,4}$/, 'cardCvc'),
  })
  .refine((v) => {
    const m = v.exp.match(/^(\d{2})\s?\/\s?(\d{2})$/);
    if (!m) return true;
    const end = new Date(2000 + Number(m[2]), Number(m[1]), 1);
    return end.getTime() > Date.now();
  }, { message: 'cardExpired', path: ['exp'] });
export type CardForm = z.infer<typeof cardSchema>;

export const NOTIFICATION_KINDS = ['generation_done', 'generation_failed', 'low_credits', 'invoice', 'product_update', 'follow', 'comment_reply'] as const;
const channel = z.object({ email: z.boolean(), inApp: z.boolean() });

export const DATE_FORMATS = ['auto', 'dmy', 'mdy', 'ymd'] as const;
export const NUMBER_FORMATS = ['auto', 'comma', 'dot', 'space'] as const;
export const REGIONS = COUNTRIES;
export const TIME_ZONES = [
  'Asia/Riyadh', 'Asia/Dubai', 'Asia/Kuwait', 'Asia/Qatar', 'Asia/Bahrain', 'Asia/Muscat', 'Africa/Cairo', 'Asia/Amman',
  'Africa/Casablanca', 'Europe/Istanbul', 'Europe/London', 'Europe/Berlin', 'Europe/Paris', 'America/New_York', 'America/Los_Angeles', 'UTC',
] as const;
export const CURRENCIES = ['USD', 'SAR', 'AED', 'EUR'] as const;

export const IMAGE_RESOLUTIONS = ['1K', '2K', '4K'] as const;
export const VIDEO_RESOLUTIONS = ['480p', '720p', '1080p', '4K'] as const;
export const ASPECTS = ['1:1', '4:5', '9:16', '16:9', '21:9'] as const;

/** PATCH /api/settings/preferences — every field optional. */
export const preferencesPatchSchema = z
  .object({
    locale: z.enum(['en', 'ar']),
    theme: z.enum(['dark', 'light', 'system']),
    reduceMotion: z.boolean(),
    timeZone: z.enum(TIME_ZONES),
    currency: z.enum(CURRENCIES),
    region: z.enum(REGIONS),
    dateFormat: z.enum(DATE_FORMATS),
    numberFormat: z.enum(NUMBER_FORMATS),
    lowCreditThreshold: z.number().int('int').min(0, 'min0').max(100000, 'tooLarge'),
    lowCreditAlert: z.boolean(),
    defaults: z.object({
      imageModel: z.string().min(1).max(40),
      videoModel: z.string().min(1).max(40),
      imageResolution: z.enum(IMAGE_RESOLUTIONS),
      resolution: z.enum(VIDEO_RESOLUTIONS),
      aspectRatio: z.enum(ASPECTS),
      resultsCount: z.number().int().min(1).max(4),
      autoEnhance: z.boolean(),
      soundOn: z.boolean(),
      autoPublish: z.boolean(),
      watermark: z.boolean(),
    }),
    notifications: z.object(Object.fromEntries(NOTIFICATION_KINDS.map((k) => [k, channel])) as Record<(typeof NOTIFICATION_KINDS)[number], typeof channel>),
  })
  .partial();
export type PreferencesPatch = z.infer<typeof preferencesPatchSchema>;

export const privacyPatchSchema = z.object({ optOutTraining: z.boolean(), hideFromCommunity: z.boolean() }).partial();

export const TEAM_ROLES = ['admin', 'member', 'viewer'] as const;
export const teamInviteSchema = z.object({ email: z.string().trim().toLowerCase().email('email').max(200, 'tooLong'), role: z.enum(TEAM_ROLES) });

export const apiKeyCreateSchema = z.object({ name: z.string().trim().min(2, 'nameShort').max(40, 'tooLong') });

export const referralInviteSchema = z.object({ email: z.string().trim().toLowerCase().email('email').max(200, 'tooLong') });

/** First zod issue message → translation key (falls back to "invalid"). */
export const firstIssue = (err: z.ZodError) => err.issues[0]?.message ?? 'invalid';
