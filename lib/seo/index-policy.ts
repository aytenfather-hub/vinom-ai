/** Hosts that may be indexed by search engines. Everything else (staging, previews, localhost) is closed. */
export const INDEXABLE_HOSTS = ['vinomai.com', 'www.vinomai.com'] as const;

export function isIndexableHost(host: string | null | undefined): boolean {
  const h = (host ?? '').toLowerCase().split(':')[0].trim();
  return (INDEXABLE_HOSTS as readonly string[]).includes(h);
}

/** Canonical origin used in sitemap/robots: production is always https://vinomai.com. */
export function originFor(host: string | null | undefined, proto = 'https'): string {
  const h = (host ?? '').toLowerCase().trim();
  if (isIndexableHost(h)) return 'https://vinomai.com';
  return h ? `${proto}://${h}` : 'http://localhost:3000';
}

/** The one public origin: canonical links, og URLs and hreflang always name it, whatever host served the page. */
export const SITE_ORIGIN = 'https://vinomai.com';

const LOCALE_PATH = /^\/(ar|en)(\/.*)?$/;

/**
 * HTTP Link header for a page: rel=canonical to the same path on vinomai.com, plus hreflang alternates.
 * Search engines read it like the <link> tags, so every page gets one without touching each page file.
 */
export function canonicalLinkHeader(pathname: string): string | null {
  const m = LOCALE_PATH.exec(pathname);
  if (!m) return null;
  const rest = m[2] && m[2] !== '/' ? m[2].replace(/\/+$/, '') : '';
  const enc = (path: string) => encodeURI(path);
  return [
    `<${SITE_ORIGIN}${enc(`/${m[1]}${rest}`)}>; rel="canonical"`,
    `<${SITE_ORIGIN}${enc(`/ar${rest}`)}>; rel="alternate"; hreflang="ar"`,
    `<${SITE_ORIGIN}${enc(`/en${rest}`)}>; rel="alternate"; hreflang="en"`,
    `<${SITE_ORIGIN}${enc(`/en${rest}`)}>; rel="alternate"; hreflang="x-default"`,
  ].join(', ');
}
