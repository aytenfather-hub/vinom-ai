import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { originFor } from '@/lib/seo/index-policy';
import { blogPosts } from '@/lib/content/blog';
import { helpArticles } from '@/lib/content/help';
import { models } from '@/lib/catalog/models';
import { TOOL_CATEGORIES } from '@/components/marketing/tools-directory';
import { llmsOn } from '@/lib/seo/llms';

const STATIC = ['', '/pricing', '/models', '/tools', '/explore', '/presets', '/creators', '/blog', '/changelog', '/help', '/about', '/contact', '/developers', '/enterprise', '/referral', '/legal/terms', '/legal/acceptable-use', '/legal/privacy', '/legal/cookies', '/legal/refunds'];

/** Every public page in Arabic and English, each with hreflang alternates. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const h = await headers();
  const origin = originFor(h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto') ?? 'https');
  const paths: { path: string; lastModified?: string; priority: number }[] = [
    ...STATIC.map((path) => ({ path, priority: path === '' ? 1 : path === '/pricing' || path === '/models' || path === '/tools' ? 0.9 : 0.6 })),
    ...TOOL_CATEGORIES.map((c) => ({ path: `/tools/${c}`, priority: 0.8 })),
    // public model pages only: no internal utilities (scribe, lip-sync, dubbing…) and no retired models
    ...models.filter((m) => !m.utility && m.enabled).map((m) => ({ path: `/models/${m.slug}`, priority: 0.7 })),
    ...blogPosts.map((p) => ({ path: `/blog/${p.slug}`, lastModified: p.date, priority: 0.6 })),
    ...helpArticles.map((a) => ({ path: `/help/${a.slug}`, priority: 0.4 })),
  ];
  // the files for AI assistants (flag `seo.llms_txt`): one URL each, no language versions
  const agentFiles: MetadataRoute.Sitemap = (await llmsOn())
    ? ['/llms.txt', '/pricing.md'].map((p) => ({ url: `${origin}${p}`, changeFrequency: 'daily' as const, priority: 0.5 }))
    : [];
  return [...agentFiles, ...paths.flatMap(({ path, lastModified, priority }) => {
    const languages = { ar: `${origin}/ar${path}`, en: `${origin}/en${path}`, 'x-default': `${origin}/en${path}` };
    return (['ar', 'en'] as const).map((l) => ({
      url: `${origin}/${l}${path}`,
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: path === '' || path === '/explore' ? ('daily' as const) : ('weekly' as const),
      priority,
      alternates: { languages },
    }));
  })];
}
