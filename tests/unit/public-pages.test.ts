import { describe, expect, it, vi } from 'vitest';
import { readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'vinomai.com' }) }));

import { publicPages, publicModels, PAGES } from '@/lib/seo/public-pages';
import { tools, TOOL_CATEGORY_ORDER } from '@/lib/catalog/tools';
import { blogPosts } from '@/lib/content/blog';
import { helpArticles } from '@/lib/content/help';
import { LEGAL_PATHS } from '@/config/company';

const O = 'https://vinomai.com';

/**
 * llms.txt must always list every public page: the sitemap and llms.txt are built from one list (lib/seo/public-pages),
 * and this fails if the sitemap has a page llms.txt does not, or if a public page exists in app/ but is on neither.
 */
describe('llms.txt covers every public page', () => {
  it('every page in sitemap.xml is in /llms.txt', async () => {
    const { default: sitemap } = await import('@/app/sitemap');
    const { llmsText } = await import('@/lib/seo/llms');
    const [map, txt] = await Promise.all([sitemap(), llmsText(O)]);
    const pages = map.filter((x) => !/\/(llms\.txt|pricing\.md)$/.test(x.url));
    expect(pages.length).toBeGreaterThan(50);
    const missing: string[] = [];
    for (const { url } of pages) {
      const path = url.replace(/^https:\/\/vinomai\.com\/(ar|en)/, '');
      // every page exists in both languages: the English link must be there for each one
      if (!txt.includes(`(${O}/en${path})`)) missing.push(url);
    }
    expect(missing).toEqual([]);
  });

  it('the Arabic part links every page that is not a catalog item (models, posts, articles are named in the English list)', async () => {
    const { llmsText } = await import('@/lib/seo/llms');
    const txt = await llmsText(O);
    const ar = txt.slice(txt.indexOf('## بالعربية'));
    for (const p of publicPages().filter((x) => !x.model && !x.path.startsWith('/help/') && !x.path.startsWith('/blog/'))) {
      expect(ar, p.path || '/').toContain(`(${O}/ar${p.path})`);
    }
  });

  it('new catalog items appear by themselves: every model, tool category, post and article', async () => {
    const { llmsText } = await import('@/lib/seo/llms');
    const txt = await llmsText(O);
    for (const m of publicModels()) expect(txt, m.slug).toContain(`(${O}/en/models/${m.slug})`);
    for (const c of TOOL_CATEGORY_ORDER) expect(txt, c).toContain(`(${O}/en/tools/${c})`);
    for (const t of tools.filter((x) => x.category !== 'edit')) expect(txt, t.slug).toContain(t.name.en);
    for (const p of blogPosts) expect(txt, p.slug).toContain(`(${O}/en/blog/${p.slug})`);
    for (const a of helpArticles) expect(txt, a.slug).toContain(`(${O}/en/help/${a.slug})`);
  });

  it('/pricing.md prices every tool (the same "from" as its card)', async () => {
    const { pricingMarkdown } = await import('@/lib/seo/llms');
    const md = await pricingMarkdown(O);
    for (const t of tools) {
      const row = md.split('\n').find((l) => l.startsWith(`| [${t.name.en}](`) || l.startsWith(`| ${t.name.en} |`));
      expect(row, t.slug).toBeTruthy();
      expect(row, t.slug).toContain(`${t.fromCost} ✦`);
    }
  });
});

describe('every public route in app/ is on the list', () => {
  /** route folders under app/[locale]/(marketing) that hold a page.tsx, as paths ('' = home) */
  const routes = (): string[] => {
    const root = join(process.cwd(), 'app', '[locale]', '(marketing)');
    const out: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (f === 'page.tsx') {
          const rel = relative(root, dir).split(sep).filter((s) => s && !/^\(.*\)$/.test(s));
          out.push(rel.length ? `/${rel.join('/')}` : '');
        }
      }
    };
    walk(root);
    return out;
  };

  /** routes that are not pages of their own in the index, and why */
  const NOT_LISTED: Record<string, string> = {
    '/terms': 'redirects to /legal/terms',
    '/privacy': 'redirects to /legal/privacy',
    '/refunds': 'redirects to /legal/refunds',
    '/acceptable-use': 'redirects to /legal/acceptable-use',
    '/u': 'redirects to /creators',
    '/u/[username]': 'a person’s profile (not indexed when missing; listed through Explore)',
    '/s/[token]': 'a private share link (noindex)',
    '/verify/[token]': 'an invoice check link',
    '/explore/[id]': 'one published work (reached from Explore)',
    '/legal/[doc]/v/[version]': 'an archived version of a legal page (noindex)',
  };
  /** dynamic routes whose pages come from a catalog: each catalog item must be on the list */
  const FROM_CATALOG: Record<string, () => string[]> = {
    '/models/[slug]': () => publicModels().map((m) => `/models/${m.slug}`),
    '/tools/[category]': () => TOOL_CATEGORY_ORDER.map((c) => `/tools/${c}`),
    '/blog/[slug]': () => blogPosts.map((p) => `/blog/${p.slug}`),
    '/help/[slug]': () => helpArticles.map((a) => `/help/${a.slug}`),
    '/legal/[doc]': () => [LEGAL_PATHS.terms, LEGAL_PATHS.acceptableUse, LEGAL_PATHS.privacy, LEGAL_PATHS.cookies, LEGAL_PATHS.refunds],
  };

  it('a new public page fails here until it is added to lib/seo/public-pages (then the sitemap and llms.txt have it)', () => {
    const listed = new Set(publicPages().map((p) => p.path));
    const unknown: string[] = [];
    for (const r of routes()) {
      if (r in NOT_LISTED) continue;
      if (r in FROM_CATALOG) {
        for (const p of FROM_CATALOG[r]()) if (!listed.has(p)) unknown.push(p);
        continue;
      }
      if (r.includes('[')) { unknown.push(`${r} (dynamic: add it to FROM_CATALOG or NOT_LISTED)`); continue; }
      if (!listed.has(r)) unknown.push(r);
    }
    expect(unknown).toEqual([]);
  });

  it('the list has no page that does not exist', () => {
    const rs = new Set(routes());
    for (const p of PAGES) {
      const legal = p.path.startsWith('/legal/');
      expect(legal ? rs.has('/legal/[doc]') : rs.has(p.path), p.path || '/').toBe(true);
    }
  });
});
