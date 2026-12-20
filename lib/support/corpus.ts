import { helpArticles, type HelpBlock } from '@/lib/content/help';

/** Plain-text help center in one language, for the support assistant's prompt. Pure (no server imports). */
const blockText = (b: HelpBlock, loc: 'ar' | 'en') =>
  b.type === 'ul' || b.type === 'steps' ? b.items.map((x, i) => `${b.type === 'steps' ? `${i + 1}.` : '-'} ${x[loc]}`).join('\n') : b.text[loc];

export function helpCorpus(loc: 'ar' | 'en') {
  return helpArticles
    .map((a) => `<article slug="${a.slug}">\n# ${a.title[loc]}\n${a.excerpt[loc]}\n${a.body.map((b) => blockText(b, loc)).join('\n')}\n</article>`)
    .join('\n\n');
}

export const HELP_SLUGS = new Set(helpArticles.map((a) => a.slug));

/** Keep only real article slugs, without repeats, at most three. */
export function cleanSlugs(slugs: string[]) {
  return [...new Set(slugs.map((s) => s.trim()).filter((s) => HELP_SLUGS.has(s)))].slice(0, 3);
}
