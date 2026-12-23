import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { isIndexableHost, originFor } from '@/lib/seo/index-policy';

/** Open on vinomai.com only; staging and every other host is fully closed to all crawlers. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  if (!isIndexableHost(host)) return { rules: [{ userAgent: '*', disallow: '/' }] };
  const origin = originFor(host);
  return {
    rules: [{ userAgent: '*', allow: ['/', '/llms.txt', '/pricing.md'], disallow: ['/api/', '/ar/app', '/en/app', '/ar/admin', '/en/admin', '/ar/dev', '/en/dev', '/ar/s/', '/en/s/'] }],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
