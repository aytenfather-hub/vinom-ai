'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { ChevronRight, Search, X } from 'lucide-react';
import { Link } from '@/i18n/navigation';

export type HelpSearchItem = { slug: string; title: string; excerpt: string; category: string; /** other-language title + excerpt, so either language finds the article */ alt?: string; /** link (no language prefix); default /help/<slug> */ href?: string };

/** Normalise for matching: lower-case, strip Arabic diacritics/tatweel, unify alef/yaa/taa marbuta. */
const norm = (s: string) =>
  s.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

/** `label`/`placeholder`/`id`: for a search beyond help articles (the 404 page searches the whole site). */
export function HelpSearch({ items, popular, label, placeholder, id = 'help' }: { items: HelpSearchItem[]; popular: string[]; label?: string; placeholder?: string; id?: string }) {
  const site = id !== 'help'; // a whole-site search counts results, not articles
  const t = useTranslations('help');
  const [q, setQ] = React.useState('');
  const query = norm(q.trim());
  const results = React.useMemo(() => {
    if (!query) return [];
    const terms = query.split(/\s+/).filter(Boolean);
    return items
      .map((it) => {
        const title = norm(it.title), body = norm(`${it.excerpt} ${it.category} ${it.alt ?? ''}`);
        let score = 0;
        for (const term of terms) {
          if (title.includes(term)) score += 3;
          else if (body.includes(term)) score += 1;
          else return null;
        }
        return { it, score };
      })
      .filter((x): x is { it: HelpSearchItem; score: number } => !!x)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.it);
  }, [items, query]);

  return (
    <div className="w-full max-w-2xl">
      <form role="search" onSubmit={(e) => e.preventDefault()} className="relative">
        <label htmlFor={`${id}-q`} className="sr-only">{label ?? t('searchLabel')}</label>
        <Search className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-text-muted" aria-hidden />
        <input
          id={`${id}-q`}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder ?? t('searchPlaceholder')}
          autoComplete="off"
          aria-controls={`${id}-results`}
          className="h-14 w-full rounded-lg border border-line bg-surface-2 pe-12 ps-12 t-body-l text-text outline-none transition-colors placeholder:text-text-muted/70 focus:border-ultra focus:ring-2 focus:ring-ultra-soft [&::-webkit-search-cancel-button]:hidden"
          data-testid={`${id}-search`}
        />
        {q ? (
          <button type="button" onClick={() => setQ('')} className="absolute end-2 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-md text-text-muted hover:bg-surface-3 hover:text-text" aria-label={t('clearSearch')}>
            <X className="size-4" />
          </button>
        ) : null}
      </form>
      <div id={`${id}-results`} aria-live="polite">
        {query ? (
          <div className="mt-3 overflow-hidden rounded-lg border border-line bg-surface-1 text-start">
            <p className="border-b border-line px-4 py-2 t-caption text-text-muted">{site ? t('siteResultsCount', { n: results.length }) : t('resultsCount', { n: results.length })}</p>
            {results.length ? (
              <ul>
                {results.map((r) => (
                  <li key={r.href ?? r.slug}>
                    <Link href={r.href ?? `/help/${r.slug}`} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0 hover:bg-surface-2">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="t-label text-text">{r.title}</span>
                        <span className="truncate t-caption text-text-muted">{r.category} · {r.excerpt}</span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-text-muted rtl:-scale-x-100" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-col items-start gap-2 px-4 py-4">
                <p className="t-body text-text-muted">{t('noResults', { q: q.trim() })}</p>
                <Link href="/contact" className="t-label text-ember-ink underline-offset-4 hover:underline">{t('askUs')}</Link>
              </div>
            )}
          </div>
        ) : (
          <p className="mt-3 flex flex-wrap items-center gap-2 t-caption text-text-muted">
            {t('trySearching')}
            {popular.map((p) => (
              <button key={p} type="button" onClick={() => setQ(p)} className="rounded-sm border border-line bg-surface-1 px-2 py-1 text-text hover:bg-surface-2">{p}</button>
            ))}
          </p>
        )}
      </div>
    </div>
  );
}
