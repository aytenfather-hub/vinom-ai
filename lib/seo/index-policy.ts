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
