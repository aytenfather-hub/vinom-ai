import { appEnv, isRealData, siteUrl } from '@/lib/env';

/** The live site's addresses: a staging-only route never runs on any of them, whatever APP_ENV says. */
export const LIVE_HOSTS = ['vinomai.com', 'www.vinomai.com', 'poetic-lemonchiffon-rail-50.hostingersite.com'] as const;

const hostOf = (u: string | null | undefined) => {
  try { return u ? new URL(u.includes('://') ? u : `https://${u}`).hostname.toLowerCase() : ''; } catch { return ''; }
};

/**
 * Two locks, both must pass:
 *  1) APP_ENV is exactly "staging" (the live site runs with APP_ENV=production) and the data is real;
 *  2) neither this deployment's own address (NEXT_PUBLIC_SITE_URL) nor the address the request came to is the live site.
 */
export function stagingOnlyAllowed(req?: Request): boolean {
  if (appEnv() !== 'staging' || !isRealData()) return false;
  const own = hostOf(siteUrl());
  if (!own || (LIVE_HOSTS as readonly string[]).includes(own)) return false;
  const asked = hostOf(req?.headers.get('x-forwarded-host') ?? req?.headers.get('host') ?? null);
  if (asked && (LIVE_HOSTS as readonly string[]).includes(asked)) return false;
  return true;
}
