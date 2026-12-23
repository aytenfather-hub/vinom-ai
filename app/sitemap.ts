import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { originFor } from '@/lib/seo/index-policy';
import { publicPages } from '@/lib/seo/public-pages';
import { llmsOn } from '@/lib/seo/llms';
import { hiddenPages } from '@/lib/server/ready';

/** Every public page in Arabic and English, each with hreflang alternates. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const h = await headers();
  const origin = originFor(h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto') ?? 'https');
  // one list of public pages for the sitemap and /llms.txt (lib/seo/public-pages)
  // pages that are not ready yet (config/availability READY_PAGES) stay out
  const paths = publicPages([], await hiddenPages());
  // the files for AI assistants (flag `seo.llms_txt`): one URL each, no language versions
  const agentFiles: MetadataRoute.Sitemap = (await llmsOn())
    ? ['/llms.txt', '/pricing.md'].map((p) => ({ url: `${origin}${p}`, changeFrequency: 'daily' as const, priority: 0.5 }))
    : [];
  return [...agentFiles, ...paths.flatMap(({ path, lastModified, priority, daily }) => {
    const languages = { ar: `${origin}/ar${path}`, en: `${origin}/en${path}`, 'x-default': `${origin}/en${path}` };
    return (['ar', 'en'] as const).map((l) => ({
      url: `${origin}/${l}${path}`,
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: daily ? ('daily' as const) : ('weekly' as const),
      priority,
      alternates: { languages },
    }));
  })];
}
