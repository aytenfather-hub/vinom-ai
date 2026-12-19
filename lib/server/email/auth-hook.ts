import 'server-only';
import { z } from 'zod';
import { safePath } from '@/lib/server/auth/links';
import { authEmailContent, renderLayout, type AuthEmailKind, type EmailLocale, type RenderedEmail } from './templates';

/** What Supabase Auth posts to the Send Email hook (only the fields we use). */
export const sendEmailPayload = z.object({
  user: z.object({
    id: z.string(),
    email: z.string().optional().default(''),
    new_email: z.string().optional().nullable(),
    user_metadata: z.record(z.string(), z.unknown()).optional().nullable(),
  }),
  email_data: z.object({
    token: z.string().optional().default(''),
    token_hash: z.string().optional().default(''),
    redirect_to: z.string().optional().default(''),
    email_action_type: z.string(),
    site_url: z.string().optional().default(''),
    token_new: z.string().optional().default(''),
    token_hash_new: z.string().optional().default(''),
    old_email: z.string().optional().nullable(),
    provider: z.string().optional().nullable(),
  }),
});
export type SendEmailPayload = z.infer<typeof sendEmailPayload>;

export type PlannedEmail = RenderedEmail & { to: string; kind: AuthEmailKind; locale: EmailLocale };

const CONFIRM_TYPES = ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email'] as const;

/** Where each kind lands after the link signs the user in, when redirect_to does not say. */
const DEFAULT_NEXT: Record<string, string> = {
  signup: '/onboarding',
  invite: '/onboarding',
  magiclink: '/app',
  email: '/app',
  recovery: '/reset-password',
  email_change: '/app/settings/account',
};

const PROVIDER_NAMES: Record<string, string> = { google: 'Google', apple: 'Apple', github: 'GitHub', email: 'Email' };

/**
 * The `next` path inside redirect_to, when redirect_to points at our own callback
 * (the app always sends <site>/api/auth/callback?next=…). Anything else is ignored.
 */
export function nextFromRedirect(redirectTo: string, site: string): string | null {
  try {
    const r = new URL(redirectTo);
    if (r.origin !== new URL(site).origin) return null;
    if (r.pathname === '/api/auth/callback') {
      const n = r.searchParams.get('next');
      return n ? safePath(n, '') || null : null;
    }
    if (r.pathname === '/' && !r.search) return null; // the bare Site URL says nothing about where to go
    return safePath(r.pathname + r.search, '') || null;
  } catch {
    return null;
  }
}

/** The path in the email's language: any /en or /ar prefix is replaced by the right one. */
const prefixed = (path: string, locale: EmailLocale) => {
  const bare = path.replace(/^\/(?:en|ar)(?=\/|$)/, '') || '/';
  return `/${locale}${bare === '/' ? '' : bare}`;
};

/** Our callback with the token hash: works on any device (no PKCE verifier needed). */
export function confirmLink(site: string, tokenHash: string, type: (typeof CONFIRM_TYPES)[number], next: string) {
  const q = new URLSearchParams({ token_hash: tokenHash, type, next });
  return `${site}/api/auth/callback?${q.toString()}`;
}

/**
 * Turns one hook call into the emails to send. Pure (no I/O) so it can be unit-tested.
 * `profileLocale` comes from profiles.locale when the caller could read it.
 */
export function planAuthEmails(p: SendEmailPayload, site: string, profileLocale?: string | null): PlannedEmail[] {
  const d = p.email_data;
  const meta = p.user.user_metadata ?? {};
  const type = d.email_action_type;
  const next = nextFromRedirect(d.redirect_to, site);

  // Language: the page the user was on (its /ar prefix) wins, then their profile, then signup metadata.
  const localeFrom = (s: unknown): EmailLocale | null => (s === 'ar' ? 'ar' : s === 'en' ? 'en' : null);
  const locale: EmailLocale =
    (next ? (next === '/ar' || next.startsWith('/ar/') ? 'ar' : 'en') : null) ?? localeFrom(profileLocale) ?? localeFrom(meta.locale) ?? 'en';

  const name = typeof meta.name === 'string' ? meta.name.trim().slice(0, 60) : typeof meta.full_name === 'string' ? meta.full_name.trim().slice(0, 60) : undefined;
  const email = p.user.email ?? '';
  const target = prefixed(next ?? DEFAULT_NEXT[type] ?? '/app', locale);
  const securityUrl = `${site}${prefixed('/app/settings/security', locale)}`;
  const out: PlannedEmail[] = [];
  const add = (kind: AuthEmailKind, to: string, vars: Parameters<typeof authEmailContent>[2]) => {
    if (!to) return;
    out.push({ ...renderLayout(locale, site, authEmailContent(kind, locale, vars)), to, kind, locale });
  };

  switch (type) {
    case 'signup':
    case 'invite':
    case 'magiclink':
    case 'recovery':
    case 'email':
      add(type === 'email' ? 'magiclink' : type, email, { name, email, url: confirmLink(site, d.token_hash, type, target) });
      break;
    case 'email_change': {
      // Supabase's naming is reversed: token_hash_new goes with the CURRENT address, token_hash with the NEW one.
      const newEmail = p.user.new_email ?? '';
      const both = Boolean(d.token_hash && d.token_hash_new);
      if (both) {
        add('email_change_current', email, { name, email, newEmail, url: confirmLink(site, d.token_hash_new, 'email_change', target) });
        add('email_change_new', newEmail, { name, email, newEmail, url: confirmLink(site, d.token_hash, 'email_change', target) });
      } else {
        const hash = d.token_hash || d.token_hash_new;
        add('email_change_new', newEmail || email, { name, email, newEmail, url: confirmLink(site, hash, 'email_change', target) });
      }
      break;
    }
    case 'reauthentication':
      add('reauthentication', email, { name, email, code: d.token });
      break;
    case 'password_changed_notification':
    case 'phone_changed_notification':
    case 'mfa_factor_enrolled_notification':
    case 'mfa_factor_unenrolled_notification':
      add(type, email, { name, email, url: securityUrl });
      break;
    case 'email_changed_notification':
      // Goes to the OLD address: that is who must hear about it.
      add(type, d.old_email || email, { name, email, oldEmail: d.old_email ?? undefined, newEmail: email, url: securityUrl });
      break;
    case 'identity_linked_notification':
    case 'identity_unlinked_notification':
      add(type, email, { name, email, url: securityUrl, provider: PROVIDER_NAMES[d.provider ?? ''] ?? d.provider ?? undefined });
      break;
    default:
      break; // unknown kind: send nothing rather than a wrong email
  }
  return out;
}
