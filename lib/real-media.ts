import map from '@/config/real-media.json';
import hqMap from '@/config/real-media-hq.json';
import type { ShowcaseItem } from '@/lib/showcase';

/**
 * Real results of our own models that replace the procedural placeholder samples (/samples/...) on every
 * surface, behind flag `ui.real_media`. Files live in the public `site-media` Storage bucket (copied there by the
 * server from an admin's generations); config/real-media.json maps each sample path to its real file.
 */
const BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''}/storage/v1/object/public/site-media/`;
const table = map as Record<string, string>;
/** what pages show before the live flag is known; the flag in Admin → Flags still turns it off */
export const REAL_MEDIA_DEFAULT = true;

/** The real file for a placeholder sample path, or null (unknown path, or no Supabase URL configured). */
export function realMedia(src: string | undefined): string | null {
  if (!src || !process.env.NEXT_PUBLIC_SUPABASE_URL) return null;
  const key = table[src];
  return key ? BASE + key : null;
}

const hqTable = hqMap as Record<string, ShowcaseItem>;

/** The same picture at top quality (v2 responsive renditions, lib/showcase) for a sample path, or null. */
export function realMediaHq(src: string | undefined): ShowcaseItem | null {
  if (!src || !process.env.NEXT_PUBLIC_SUPABASE_URL) return null;
  return hqTable[src] ?? null;
}
