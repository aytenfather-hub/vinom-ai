/**
 * Showcase media at top quality (v2 renditions in the public `site-media` bucket).
 *
 * Each item has a master at the top resolution (4K or 1080p) and smaller renditions next to it:
 *   video  v2/<name>-<s>-av1.webm (AV1) and v2/<name>-<s>.mp4 (H.264 + faststart), for each short side s
 *   poster v2/<name>-poster-<w>.avif and v2/<name>-poster-<w>.webp, for each width w
 * The browser gets the smallest rendition that is still sharp for the tile it is drawn in (CSS size × DPR),
 * capped on data-saver / slow networks / low-memory devices, and the first codec it can play (AV1, then H.264).
 * Nothing here changes what a page does: only which file of the same picture is fetched.
 */

/** video: short sides (px) of the clip renditions; poster: widths (px) of the still */
export type ShowcaseItem = { name: string; video?: number[]; poster: number[] };
export type NetInfo = {
  saveData?: boolean; effectiveType?: string; deviceMemory?: number;
  /** Mbps estimate (Chrome caps it at 10) */
  downlink?: number;
  /** layout viewport width in CSS px */
  viewportW?: number;
  /** the screen's long side in device pixels */
  screenPx?: number;
};

const BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''}/storage/v1/object/public/site-media/v2/`;

/** codec strings by the rendition's short side (a level high enough for that frame size) */
function av1Codec(s: number) { return s > 1080 ? 'av01.0.12M.08' : s > 720 ? 'av01.0.08M.08' : 'av01.0.05M.08'; }
function avcCodec(s: number) { return s > 1080 ? 'avc1.640033' : s > 720 ? 'avc1.640028' : 'avc1.64001F'; }

/** Data saver or a slow network: show the poster only, never fetch a clip. */
export function posterOnly(net: NetInfo = {}): boolean {
  return !!net.saveData || /(^|-)2g|3g/.test(net.effectiveType ?? '');
}

/**
 * Largest rendition worth fetching on this screen, network and device (Infinity = no cap):
 * phones ≤ 720p; others ≤ 1080p, except 4K for a large screen (≥ 2560 device px) on a fast connection.
 */
export function heightCap(net: NetInfo = {}): number {
  if (posterOnly(net)) return 720;
  if (net.viewportW !== undefined && net.viewportW < 768) return 720;
  if ((net.deviceMemory ?? 8) < 4) return 1080;
  const slow = net.effectiveType !== undefined && (net.effectiveType !== '4g' || (net.downlink ?? 10) < 8);
  if (slow || (net.screenPx !== undefined && net.screenPx < 2560)) return 1080;
  return Infinity;
}

/** Smallest available size ≥ need (CSS px × DPR, DPR capped at 2), within the cap; else the largest within it; else the smallest. */
export function pickSize(available: readonly number[], css: number, dpr = 1, cap = Infinity): number {
  const sorted = [...available].sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const need = Math.ceil(Math.max(1, css) * Math.min(Math.max(dpr, 1), 2));
  const allowed = sorted.filter((s) => s <= cap);
  if (!allowed.length) return sorted[0];
  return allowed.find((s) => s >= need) ?? allowed[allowed.length - 1];
}

/** <source> list for one height: AV1 first (smaller), H.264 for everyone else. */
export function videoSources(item: ShowcaseItem, h: number): { src: string; type: string }[] {
  return [
    { src: `${BASE}${item.name}-${h}-av1.webm`, type: `video/webm; codecs="${av1Codec(h)}"` },
    { src: `${BASE}${item.name}-${h}.mp4`, type: `video/mp4; codecs="${avcCodec(h)}"` },
  ];
}

export function posterUrl(item: ShowcaseItem, w: number, fmt: 'webp' | 'avif' = 'webp'): string {
  return `${BASE}${item.name}-poster-${w}.${fmt}`;
}

/** srcset for <picture>/<img>: every width of the poster in one format. */
export function posterSrcSet(item: ShowcaseItem, fmt: 'webp' | 'avif'): string {
  return [...item.poster].sort((a, b) => a - b).map((w) => `${posterUrl(item, w, fmt)} ${w}w`).join(', ');
}

/** The device's network hints (Chrome/Android only; others report nothing → no cap). */
export function netInfo(): NetInfo {
  if (typeof navigator === 'undefined') return {};
  const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; downlink?: number }; deviceMemory?: number };
  const dpr = window.devicePixelRatio || 1;
  return {
    saveData: nav.connection?.saveData,
    effectiveType: nav.connection?.effectiveType,
    downlink: nav.connection?.downlink,
    deviceMemory: nav.deviceMemory,
    viewportW: window.innerWidth,
    screenPx: Math.round(Math.max(window.screen?.width ?? 0, window.screen?.height ?? 0) * dpr),
  };
}
