/**
 * Search Console ownership, without DNS: the <meta name="google-site-verification"> value Google gives for vinomai.com
 * (an HTML-tag check; the value is public, it appears in every page). Set GOOGLE_SITE_VERIFICATION on the host, or put
 * the value here. Empty: no tag. The sitemap to submit is https://vinomai.com/sitemap.xml.
 */
export const GOOGLE_SITE_VERIFICATION: string = (process.env.GOOGLE_SITE_VERIFICATION ?? '').trim() || '';
