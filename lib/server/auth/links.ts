import 'server-only';
import { pathPrefix } from '@/i18n/routing';
import { z } from 'zod';
import { siteUrl } from '@/lib/env';

export const localeField = z.enum(['en', 'ar']).optional();
export const prefixFor = (locale?: 'en' | 'ar') => pathPrefix(locale);

/** Only same-origin absolute paths ("/x", not "//x" or "/\\x") may be used as a post-auth target. */
export function safePath(p: string | null | undefined, fallback: string): string {
  if (!p || !p.startsWith('/') || p.startsWith('//') || p.startsWith('/\\') || p.length > 500) return fallback;
  return p;
}

/** Link that Supabase puts in auth emails; lands on our callback which signs the user in, then goes to `next`. */
export const authCallbackUrl = (next: string) => `${siteUrl()}/api/auth/callback?next=${encodeURIComponent(safePath(next, '/app'))}`;
