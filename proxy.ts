import createMiddleware from 'next-intl/middleware';
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import { SESSION_COOKIE } from './lib/server/session-constants';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { isRealData, supabasePublic } from './lib/env';
import { forwardedClientHeaders } from './lib/supabase/forward';
import { canonicalLinkHeader, isIndexableHost, SITE_ORIGIN } from './lib/seo/index-policy';
import { isVerificationFetcher, verificationHtml } from '@/config/site-verification';
import { legacyTarget } from './config/legacy-paths';
import { preferredLocale } from './lib/preferred-locale';

const PUBLIC_DIR = join(process.cwd(), 'public');

const intl = createMiddleware(routing);

// Optimistic auth gate only. Real checks (ownership, role) happen in route handlers and server layouts.
const PROTECTED = /^\/(?:(?:ar|en)\/)?(app|admin)(\/|$)/;
// Pages whose server code reads the session (so it must be fresh). Every other page is the same for everyone:
// no session work and no Set-Cookie there, so the CDN can cache it (see the marketing layout's revalidate).
const SESSION_PAGES = /^\/(?:(?:ar|en)\/)?(app|admin|explore|u|login|signup|onboarding|verify-email|reset-password|forgot-password)(\/|$)/;
const hasSupabaseSession = (req: NextRequest) => req.cookies.getAll().some((c) => c.name.startsWith('sb-') && c.name.includes('-auth-token'));

const localeOf = (req: NextRequest) => preferredLocale(req.cookies.get('VINOM_LOCALE')?.value, req.headers.get('accept-language'));

function toLogin(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // the page's own prefix decides; a bare path follows the saved language, else the browser's
  const isAr = /^\/ar(\/|$)/.test(pathname) || (!/^\/en(\/|$)/.test(pathname) && localeOf(req) === 'ar');
  const url = req.nextUrl.clone();
  // a visitor who typed an idea on the home page and pressed Generate is asked to sign up (not log in):
  // the page says the idea is saved and brings them back to it (lib/pending-prompt.ts)
  const fromHome = req.nextUrl.searchParams.get('from') === 'home' && /\/app\/(image|video)$/.test(pathname);
  url.pathname = `${isAr ? '/ar' : '/en'}/${fromHome ? 'signup' : 'login'}`;
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

/**
 * Real-data mode: when Supabase auth cookies are present, validate the access token and refresh it
 * if it expired (the refreshed cookies are written on whatever response we return), so Server
 * Components, which cannot set cookies, always see a fresh session. A 2FA account that has not
 * entered its code yet counts as signed out here (the login page shows the code step).
 */
async function realSession(req: NextRequest) {
  const pending: { name: string; value: string; options: Record<string, unknown> }[] = [];
  let signedIn = false;
  const { url, key } = supabasePublic();
  if (url && key && hasSupabaseSession(req)) {
    const sb = createServerClient(url, key, {
      global: { headers: forwardedClientHeaders(req.headers) },
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => {
          for (const c of list) {
            req.cookies.set(c.name, c.value);
            pending.push(c);
          }
        },
      },
    });
    try {
      const { data } = await sb.auth.getClaims();
      signedIn = Boolean(data?.claims?.sub);
      if (signedIn && data?.claims?.aal !== 'aal2') {
        // Two-factor on but no code entered yet: send protected pages to the login page's code step.
        const aal = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
        if (aal.data?.nextLevel === 'aal2') signedIn = false;
      }
    } catch {
      signedIn = false;
    }
  }
  return { signedIn, apply: (res: NextResponse) => { for (const c of pending) res.cookies.set(c.name, c.value, c.options); return res; } };
}

/**
 * Staging, previews and every host but vinomai.com stay out of search results, whatever robots.txt the host serves.
 * Every page (any host) names its vinomai.com twin as canonical, so search engines credit only the real domain.
 */
function seo(req: NextRequest, res: NextResponse) {
  if (!isIndexableHost(hostOf(req))) res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  if (res.status < 300 || res.status >= 400) {
    const link = canonicalLinkHeader(req.nextUrl.pathname);
    if (link) res.headers.append('Link', link);
  }
  return res;
}

const hostOf = (req: NextRequest) => (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '').toLowerCase().split(':')[0];

export default async function proxy(req: NextRequest) {
  // one public name: www.vinomai.com → vinomai.com, same path and query
  // a link from the site vinomai.com pointed at before (Google still lists them): for good, to the closest page now
  const old = FILE_LIKE.test(req.nextUrl.pathname) ? null : legacyTarget(req.nextUrl.pathname);
  const oldPath = old ? `/${old.locale ?? localeOf(req)}${old.to === '/' ? '' : old.to}` : null;
  // one public name, one step: www.vinomai.com/videos → vinomai.com/ar/tools/video
  if (hostOf(req) === 'www.vinomai.com') return noStaleHtml(NextResponse.redirect(`${SITE_ORIGIN}${oldPath ?? req.nextUrl.pathname}${req.nextUrl.search}`, 301));
  if (FILE_LIKE.test(req.nextUrl.pathname)) return fileRequest(req);
  if (old && oldPath) {
    const url = req.nextUrl.clone();
    url.pathname = oldPath;
    return noStaleHtml(seo(req, NextResponse.redirect(url, 301)));
  }
  if (req.nextUrl.pathname === '/') {
    // Search Console reads the home page's <head>; "/" only redirects, so Google's checker gets a page with the tag here
    if (isVerificationFetcher(req.headers.get('user-agent'))) {
      // never stored: the CDN must not hand this page to visitors in place of the redirect
      const page = new NextResponse(verificationHtml(`/${localeOf(req)}`), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
      const res = noStaleHtml(seo(req, page));
      res.headers.set('Cache-Control', 'no-store, max-age=0');
      res.headers.set('CDN-Cache-Control', 'no-store');
      res.headers.set('Vary', 'User-Agent, Accept-Language, Cookie');
      return res;
    }
  }
  return noStaleHtml(seo(req, await route(req)));
}

/** Which build answered (the service worker keeps only pages that carry it: never a foreign or stale copy). */
const BUILD = process.env.VINOM_COMMIT ?? 'dev';

/**
 * Never a stale page from the CDN.
 * - A redirect (the bare "/" → /ar or /en by the browser's language or the saved one, a page → login…) depends on the
 *   visitor: it is never stored (no-store) and says what it depends on (Vary). A CDN that kept "/" for 30 days is what
 *   left visitors on a blank page in December 2026 (an old site's HTML whose files were gone).
 * - Every page names its build (x-vinom-build), so a copy from another site or build can be told apart.
 */
function noStaleHtml(res: NextResponse) {
  if (res.status >= 300 && res.status < 400) {
    res.headers.set('Cache-Control', 'no-store, max-age=0');
    res.headers.set('CDN-Cache-Control', 'no-store');
    res.headers.set('Vary', 'Accept-Language, Cookie');
  }
  res.headers.set('x-vinom-build', BUILD);
  return res;
}

/**
 * A request for a file (by its extension). An existing file (public/ or one of the app's own metadata files) goes on as
 * before; a missing one gets a tiny text 404 instead of the full not-found page (bots and old links ask for many).
 */
const FILE_LIKE = /\.(?:png|jpe?g|gif|webp|avif|svg|ico|css|js|mjs|map|txt|xml|json|webmanifest|woff2?|ttf|otf|eot|mp4|webm|mov|m4v|mp3|wav|ogg|pdf|zip|gz|rar|7z|php|asp|aspx|env|ini|bak|old|sql|yml|yaml|log)$/i;
const APP_FILES = new Set(['/robots.txt', '/sitemap.xml', '/manifest.webmanifest', '/icon.svg', '/llms.txt']);
const known = new Map<string, boolean>();
function fileExists(pathname: string) {
  let hit = known.get(pathname);
  if (hit === undefined) {
    let rel = '';
    try { rel = decodeURIComponent(pathname); } catch { rel = ''; }
    hit = !!rel && !rel.includes('..') && !rel.includes('\0') && existsSync(join(PUBLIC_DIR, rel)) && statSync(join(PUBLIC_DIR, rel)).isFile();
    if (known.size < 5000) known.set(pathname, hit);
  }
  return hit;
}
function fileRequest(req: NextRequest) {
  const p = req.nextUrl.pathname;
  if (APP_FILES.has(p) || p.startsWith('/_next/') || fileExists(p)) return NextResponse.next();
  return new NextResponse('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}

async function route(req: NextRequest) {
  const isProtected = PROTECTED.test(req.nextUrl.pathname);
  const sessionPage = isProtected || SESSION_PAGES.test(req.nextUrl.pathname);
  if (isRealData() && sessionPage) {
    const s = await realSession(req);
    if (isProtected && !s.signedIn) return s.apply(toLogin(req));
    return s.apply(intl(req));
  }
  if (isProtected && !req.cookies.get(SESSION_COOKIE)?.value) return toLogin(req);
  return sessionPage ? intl(req) : publicPage(req, intl(req));
}

/**
 * A public page (language in the URL, no session work) is the same for everyone, so the CDN may keep it: it must not
 * carry a Set-Cookie. The language cookie is written by the page itself instead (layout PREFS_SCRIPT).
 */
function publicPage(req: NextRequest, res: NextResponse) {
  if (res.status === 200 && /^\/(ar|en)(\/|$)/.test(req.nextUrl.pathname)) res.headers.delete('set-cookie');
  return res;
}

export const config = {
  // Everything except API, Next internals and static files
  matcher: [
    '/((?!api|_next|_vercel|samples|brand|lottie|.*\\..*).*)',
    '/u/:path*', '/en/u/:path*', '/ar/u/:path*', // usernames contain dots (layla.creates) → still route /u/* through i18n
    // file requests (not the hashed build files): a missing one answers a tiny 404, see fileRequest()
    '/((?!_next/|api/).*\\.(?:png|jpe?g|gif|webp|avif|svg|ico|css|js|mjs|map|txt|xml|json|webmanifest|woff2?|ttf|otf|eot|mp4|webm|mov|m4v|mp3|wav|ogg|pdf|zip|gz|rar|7z|php|asp|aspx|env|ini|bak|old|sql|yml|yaml|log))',
  ],
};
