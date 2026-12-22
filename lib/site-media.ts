/**
 * Base URL of the public site files (showcase images and clips, tool cards, hero wall): the `site-media` bucket.
 * Supabase Storage by default. After the site files are copied to R2 (scripts/r2-migrate-site.mjs) and checked,
 * setting NEXT_PUBLIC_SITE_MEDIA_URL to the R2 public address + `/site-media` moves every page to R2 at the next
 * build — the same file names, nothing else changes. Unset = Supabase, as before.
 */
const custom = (process.env.NEXT_PUBLIC_SITE_MEDIA_URL ?? '').replace(/\/+$/, '');
export const SITE_MEDIA_BASE = `${custom || `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''}/storage/v1/object/public/site-media`}/`;
/** origin of the site files (for preconnect and the service worker's clip cache) */
export const SITE_MEDIA_ORIGIN = (() => { try { return new URL(SITE_MEDIA_BASE).origin; } catch { return ''; } })();
