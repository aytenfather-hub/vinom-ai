import { pathPrefix } from '@/i18n/routing';
import { z } from 'zod';

/** Zod schemas with translated messages. Pass `useTranslations('auth.validation')`. */
type T = (key: string) => string;

export const emailSchema = (t: T) => z.string().trim().min(1, { error: t('emailRequired') }).pipe(z.email({ error: t('emailInvalid') }));

export const loginSchema = (t: T) => z.object({
  email: emailSchema(t),
  password: z.string().min(1, { error: t('passwordRequired') }),
});

export const newPasswordSchema = (t: T) => z.string().min(8, { error: t('passwordShort') }).max(200, { error: t('passwordLong') });

export const signupSchema = (t: T) => z.object({
  name: z.string().trim().min(2, { error: t('nameShort') }).max(80, { error: t('nameLong') }),
  email: emailSchema(t),
  password: newPasswordSchema(t),
  terms: z.literal(true, { error: t('termsRequired') }),
});

export const forgotSchema = (t: T) => z.object({ email: emailSchema(t) });

export const resetSchema = (t: T) => z.object({
  password: newPasswordSchema(t),
  confirm: z.string().min(1, { error: t('confirmRequired') }),
}).refine((v) => v.password === v.confirm, { path: ['confirm'], error: t('passwordMismatch') });

/** First error per field: { email: '...', password: '...' } */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const k = String(issue.path[0] ?? '_');
    if (!out[k]) out[k] = issue.message;
  }
  return out;
}

/** 0–4 password score (length + variety). */
export function passwordScore(pw: string): 0 | 1 | 2 | 3 | 4 {
  if (pw.length < 8) return 0;
  let s = 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  if (pw.length >= 14) s++;
  return Math.min(4, s) as 0 | 1 | 2 | 3 | 4;
}

/** Only same-origin relative paths are allowed as ?next= targets. */
export function safeNext(next: string | null | undefined, locale: string): string {
  const fallback = `${pathPrefix(locale)}/app`;
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  return next;
}
