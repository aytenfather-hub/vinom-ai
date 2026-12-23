/**
 * Search Console ownership, without DNS: the <meta name="google-site-verification"> value Google gave for
 * https://vinomai.com/ (an HTML-tag check; the value is public, it is in every page). GOOGLE_SITE_VERIFICATION on the
 * host replaces it; empty or unset, this one is used. The sitemap to submit is https://vinomai.com/sitemap.xml.
 */
const DEFAULT_GOOGLE_SITE_VERIFICATION = 'HskOgGN8FLdhfjQH-_Ht7ADpbaftMN7KYGsR0JlC-7M';

export const GOOGLE_SITE_VERIFICATION: string = (process.env.GOOGLE_SITE_VERIFICATION ?? '').trim() || DEFAULT_GOOGLE_SITE_VERIFICATION;

const esc = (s: string) => s.replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c]!);

/**
 * "/" only redirects to /ar or /en (both carry the tag), so Google's verification fetcher gets a page at "/" with the
 * tag and links to both languages.
 */
export function verificationHtml(to: string): string {
  const meta = GOOGLE_SITE_VERIFICATION ? `<meta name="google-site-verification" content="${esc(GOOGLE_SITE_VERIFICATION)}">` : '';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">${meta}<title>VINOM AI</title><link rel="canonical" href="https://vinomai.com/en"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><p><a href="${esc(to)}">VINOM AI</a> · <a href="/ar">العربية</a> · <a href="/en">English</a></p></body></html>`;
}

export const isVerificationFetcher = (ua: string | null) => /Google-Site-Verification/i.test(ua ?? '');
