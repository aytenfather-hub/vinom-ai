import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import { SESSION_COOKIE } from './lib/server/session-constants';

const intl = createMiddleware(routing);

// Optimistic auth gate only. Real checks (ownership, role) happen in route handlers and server layouts.
const PROTECTED = /^\/(?:ar\/)?(app|admin)(\/|$)/;

export default function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PROTECTED.test(pathname) && !req.cookies.get(SESSION_COOKIE)?.value) {
    const isAr = pathname.startsWith('/ar/') || pathname === '/ar';
    const url = req.nextUrl.clone();
    url.pathname = isAr ? '/ar/login' : '/login';
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return intl(req);
}

export const config = {
  // Everything except API, Next internals and static files
  matcher: ['/((?!api|_next|_vercel|samples|brand|lottie|.*\\..*).*)', '/u/:path*', '/ar/u/:path*'], // usernames contain dots (layla.creates) → still route /u/* through i18n
};
