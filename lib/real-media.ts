import map from '@/config/real-media.json';
import hqMap from '@/config/real-media-hq.json';
import type { ShowcaseItem } from '@/lib/showcase';
import { SITE_MEDIA_BASE, SITE_MEDIA_ORIGIN } from '@/lib/site-media';

/**
 * Real results of our own models that replace the procedural placeholder samples (/samples/...) on every
 * surface, behind flag `ui.real_media`. Files live in the public `site-media` Storage bucket (copied there by the
 * server from an admin's generations); config/real-media.json maps each sample path to its real file.
 */
const BASE = SITE_MEDIA_BASE;
const table = map as Record<string, string>;
/** what pages show before the live flag is known; the flag in Admin → Flags still turns it off.
 *  Off when no media host is configured (a local demo without Supabase): the bundled sample files are shown instead. */
export const REAL_MEDIA_DEFAULT = !!SITE_MEDIA_ORIGIN;

/** The real file for a placeholder sample path, or null (unknown path, or no Supabase URL configured). */
export function realMedia(src: string | undefined): string | null {
  if (!src || !SITE_MEDIA_ORIGIN) return null;
  const key = table[src];
  return key ? BASE + key : null;
}

const hqTable = hqMap as Record<string, ShowcaseItem>;

/** The same picture at top quality (v2 responsive renditions, lib/showcase) for a sample path, or null. */
export function realMediaHq(src: string | undefined): ShowcaseItem | null {
  if (!src || !SITE_MEDIA_ORIGIN) return null;
  return hqTable[src] ?? null;
}
