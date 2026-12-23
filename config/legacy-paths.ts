/**
 * Links from the site vinomai.com pointed at before (Dec 2026 and earlier: a chat-style app on Hostinger Horizons) that
 * Google and old bookmarks still hold. Each moves for good (301) to the closest page that exists now, in the visitor's
 * language, in one step. Keys are lower case and have no language prefix; /ar/… and /en/… forms are matched too.
 *
 * Pages for signed-in people (/app/…) still pass the login gate: a signed-out visitor lands on the login page and comes
 * back after signing in. Add a line here when an old link shows up in Search Console as 404.
 */
export const LEGACY_PATHS: Record<string, string> = {
  // creating: the old "one chat for everything" lives on as the studios
  '/chat': '/app',
  '/create': '/app',
  '/studio': '/app',
  '/dashboard': '/app',
  '/workspace': '/app',
  '/home': '/',
  // what people made
  '/creations': '/app/assets',
  '/my-creations': '/app/assets',
  '/gallery': '/app/assets',
  '/library': '/app/assets',
  '/history': '/app/history',
  // tools by kind
  '/videos': '/tools/video',
  '/video': '/tools/video',
  '/video-generator': '/tools/video',
  '/text-to-video': '/tools/video',
  '/image-to-video': '/tools/video',
  '/images': '/tools/image',
  '/image': '/tools/image',
  '/image-generator': '/tools/image',
  '/text-to-image': '/tools/image',
  '/audio': '/tools/audio',
  '/music': '/tools/audio',
  '/voice': '/tools/audio',
  '/voices': '/tools/audio',
  '/text-to-speech': '/tools/audio',
  '/tts': '/tools/audio',
  '/features': '/tools',
  // the old site also wrote text and code; VINOM does not, so those land on the home page
  '/code': '/',
  '/text': '/',
  '/writer': '/',
  // account
  '/settings': '/app/settings',
  '/account': '/app/settings',
  '/profile': '/app/settings',
  '/billing': '/pricing',
  '/plans': '/pricing',
  '/subscribe': '/pricing',
  '/upgrade': '/pricing',
  '/register': '/signup',
  '/sign-up': '/signup',
  '/signin': '/login',
  '/sign-in': '/login',
  // help and company
  '/faq': '/help',
  '/support': '/contact',
  '/about-us': '/about',
  '/docs': '/developers',
  '/api': '/developers',
  // legal
  '/terms-of-service': '/legal/terms',
  '/terms-and-conditions': '/legal/terms',
  '/tos': '/legal/terms',
  '/privacy-policy': '/legal/privacy',
  '/cookies': '/legal/cookies',
  '/cookie-policy': '/legal/cookies',
  '/refund': '/legal/refunds',
  '/refund-policy': '/legal/refunds',
};

/** The new page for an old link, or null. Accepts '/videos', '/ar/videos', '/en/Videos/' (any case, a trailing slash). */
export function legacyTarget(pathname: string): { locale: 'ar' | 'en' | null; to: string } | null {
  const m = /^(?:\/(ar|en))?(\/[^?#]*?)\/?$/i.exec(pathname);
  if (!m) return null;
  const to = LEGACY_PATHS[m[2].toLowerCase()];
  if (to === undefined) return null;
  return { locale: (m[1]?.toLowerCase() as 'ar' | 'en' | undefined) ?? null, to };
}
