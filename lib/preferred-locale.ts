/** The visitor's language for a path without one: the saved choice (cookie), else the browser's, else English. */
export function preferredLocale(cookie: string | undefined, acceptLanguage: string | null): 'ar' | 'en' {
  if (cookie === 'ar' || cookie === 'en') return cookie;
  const langs = (acceptLanguage ?? '').split(',').map((part, i) => {
    const [tag, ...params] = part.trim().toLowerCase().split(';');
    const q = Number(params.find((x) => x.trim().startsWith('q='))?.trim().slice(2) ?? 1);
    return { tag: tag.split('-')[0], q: Number.isFinite(q) ? q : 0, i };
  }).filter((x) => x.tag === 'ar' || x.tag === 'en').sort((a, b) => b.q - a.q || a.i - b.i);
  return (langs[0]?.tag as 'ar' | 'en' | undefined) ?? 'en';
}
