/**
 * Where a sign-up came from (first touch in this tab): UTM tags of the landing link, else the referring site.
 * Kept only in the page's JavaScript memory (no cookie, no storage): it survives moves inside the site and is sent
 * once with the sign-up. Only short, cleaned labels are kept; never a full URL, query string or personal data.
 */
export type Attribution = {
  source: string; medium?: string; campaign?: string; content?: string; term?: string; referrer?: string; landing?: string;
};

const clean = (v: string | null | undefined, max = 64) => {
  const s = (v ?? '').trim().toLowerCase().replace(/[^a-z0-9._\-+ ]/g, '').replace(/\s+/g, '_').slice(0, max);
  return s || undefined;
};

/** Known referring sites → the same names the UTM links use. */
const HOSTS: [RegExp, string][] = [
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)(x\.com|twitter\.com|t\.co)$/, 'x'],
  [/(^|\.)threads\.(net|com)$/, 'threads'],
  [/(^|\.)snapchat\.com$/, 'snapchat'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin'],
  [/(^|\.)(pinterest\.[a-z.]+|pin\.it)$/, 'pinterest'],
  [/(^|\.)(facebook\.com|fb\.me|fb\.com|messenger\.com)$/, 'facebook'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'],
  [/(^|\.)google\.[a-z.]+$/, 'google'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)(duckduckgo\.com)$/, 'duckduckgo'],
];
export const SOURCES = ['tiktok', 'instagram', 'youtube', 'x', 'threads', 'snapchat', 'linkedin', 'pinterest', 'facebook'] as const;

/** Pure: from the landing URL's query, the referrer and the site's own host. */
export function parseAttribution(search: string, referrer: string, ownHost: string, landingPath?: string): Attribution {
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  let refHost: string | undefined;
  try { refHost = referrer ? new URL(referrer).hostname.toLowerCase().replace(/^www\./, '') : undefined; } catch { refHost = undefined; }
  if (refHost && (refHost === ownHost.replace(/^www\./, '') || refHost.endsWith('.hostingersite.com'))) refHost = undefined;
  const fromHost = refHost ? HOSTS.find(([re]) => re.test(refHost!))?.[1] : undefined;
  const source = clean(q.get('utm_source')) ?? clean(q.get('ref')) ?? fromHost ?? (refHost ? clean(refHost) : undefined) ?? 'direct';
  const landing = landingPath ? landingPath.replace(/^\/(ar|en)(?=\/|$)/, '').slice(0, 120) || '/' : undefined;
  const out: Attribution = { source };
  const add = (k: keyof Attribution, v: string | undefined) => { if (v) out[k] = v; };
  add('medium', clean(q.get('utm_medium')) ?? (fromHost && !q.get('utm_source') ? (['google', 'bing', 'duckduckgo'].includes(fromHost) ? 'organic' : 'social') : undefined));
  add('campaign', clean(q.get('utm_campaign')));
  add('content', clean(q.get('utm_content')));
  add('term', clean(q.get('utm_term')));
  add('referrer', refHost ? clean(refHost, 120) : undefined);
  add('landing', landing);
  return out;
}

/** Server-side check of what the browser sent (same cleaning; unknown keys dropped). */
export function sanitizeAttribution(v: unknown): Attribution | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const str = (k: string, max = 64) => (typeof o[k] === 'string' ? clean(o[k] as string, max) : undefined);
  const source = str('source');
  if (!source) return null;
  const out: Attribution = { source };
  for (const k of ['medium', 'campaign', 'content', 'term'] as const) { const x = str(k); if (x) out[k] = x; }
  const ref = str('referrer', 120); if (ref) out.referrer = ref;
  if (typeof o.landing === 'string' && /^\/[\w\-./]{0,119}$/.test(o.landing)) out.landing = o.landing;
  return out;
}

/** Compact form for the OAuth round trip (one query parameter). */
export const encodeAttribution = (a: Attribution) => [a.source, a.medium ?? '', a.campaign ?? '', a.content ?? '', a.term ?? '', a.referrer ?? '', a.landing ?? ''].join('|');
export function decodeAttribution(s: string | null): Attribution | null {
  if (!s || s.length > 600) return null;
  const [source, medium, campaign, content, term, referrer, landing] = s.split('|');
  return sanitizeAttribution({ source, medium, campaign, content, term, referrer, landing });
}

/** `/ar/app?vsrc=…&x=1` → { path: '/ar/app?x=1', src: '…' }. */
export function splitSource(next: string): { path: string; src: string | null } {
  const q = next.indexOf('?');
  if (q < 0) return { path: next, src: null };
  const params = new URLSearchParams(next.slice(q + 1));
  const src = params.get('vsrc');
  if (src === null) return { path: next, src: null };
  params.delete('vsrc');
  const rest = params.toString();
  return { path: next.slice(0, q) + (rest ? `?${rest}` : ''), src };
}
