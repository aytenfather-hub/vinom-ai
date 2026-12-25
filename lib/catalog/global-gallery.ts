import { toolMedia } from '@/lib/tool-media';
import type { GalleryRecipe } from '@/lib/catalog/home-gallery';
import type { ShowcaseItem } from '@/lib/showcase';

/**
 * Worldwide examples for the home gallery: real VINOM results already public in `site-media` (the tool-card clips,
 * top-quality v2 renditions). Each is the Kling 2.5 Turbo text-to-video generation the clip came from (read from the
 * generations table, 2026-12-25: 1920×1080, 5 s, 16:9, no input files), so "Try the same idea" sends the exact prompt
 * on the same model and settings. No new generation was made for this.
 */
export interface GlobalExample { tool: string; generationId: string; recipe: GalleryRecipe }

const kling = (prompt: string): GalleryRecipe => ({ kind: 'video', model: 'kling-2-5-turbo', prompt, ar: '16:9', res: '1080p', dur: 5 });

export const GLOBAL_EXAMPLES: GlobalExample[] = [
  { tool: 'film', generationId: '268af9c9-7e6d-46f1-8b44-ef8722626253', recipe: kling('Cinematic wide shot of a lone rider on a horse crossing a misty valley at dawn, film grain, epic score mood, anamorphic') },
  { tool: 'stabilize', generationId: 'e34eeb5a-cba3-4cc2-b1d7-97312a7ea66c', recipe: kling('Smooth gimbal tracking shot following a cyclist through a busy old city alley, very stable motion') },
  { tool: 'sfx', generationId: '0a50dbda-b56f-49bb-b0b6-522084afef96', recipe: kling('Ocean wave crashing on rocks in slow motion at sunset, spray glowing orange, dramatic') },
  { tool: 'url-to-ad', generationId: 'b6cabc62-8aef-4a79-ba19-05f72721f7f1', recipe: kling('A clean white smartphone lying on a desk, a pair of black sneakers rises out of the screen and spins in mid-air with orange light trails, premium product ad, no text, no letters, no logos') },
  { tool: 'color', generationId: 'dba5624c-c263-4cfa-ad66-7b538f481cf6', recipe: kling('A flat grey cityscape gradually gains a rich cinematic teal and orange color grade, slow pan') },
  { tool: 'upscale-video', generationId: '9214a165-a12e-467d-9512-c997b85418d3', recipe: kling('A soft low-resolution video of city lights transitioning into razor sharp 4K detail, slow push-in') },
  { tool: 'ad-video', generationId: '22beeaa9-b8b3-4c1b-88fb-5d07e59d95d1', recipe: kling('Sleek wireless earbuds burst out of their case and float in the air with orange light trails, fast-paced product advertisement') },
  { tool: 'edit-video', generationId: 'fafb8f70-fe72-476d-a752-75e52cecfc7f', recipe: kling('A city street scene where the daytime sky smoothly changes into a starry night sky while traffic keeps moving, seamless') },
];

export interface GlobalTile { id: string; kind: 'video'; src: string; poster: string; item?: ShowcaseItem; recipe: GalleryRecipe }

/** The worldwide tiles whose files are available (none without a media host, e.g. a local demo without Supabase). */
export function globalTiles(): GlobalTile[] {
  return GLOBAL_EXAMPLES.flatMap((g) => {
    const m = toolMedia(g.tool);
    return m?.video ? [{ id: `g-${g.tool}`, kind: 'video' as const, src: m.video, poster: m.poster, ...(m.hq ? { item: m.hq } : {}), recipe: g.recipe }] : [];
  });
}

/** A home gallery tile (lib/home-community), possibly replaced by a worldwide example. */
export interface MixTile {
  id: string; kind: 'image' | 'video'; src: string; poster?: string; width: number; height: number; author: string;
  item?: ShowcaseItem; recipe?: GalleryRecipe;
}

/**
 * Switch home.global_gallery: every other tile is a worldwide example, so the gallery is half Gulf-themed, half from
 * around the world. Without those files (no media host) the gallery stays as it was.
 */
export function mixGlobal<T extends MixTile>(items: T[], global: GlobalTile[]): T[] {
  if (!global.length) return items;
  return items.map((it, i) => {
    if (i % 2 === 0) return it;
    const g = global[((i - 1) / 2) % global.length];
    return { ...it, id: `${g.id}-${i}`, kind: g.kind, src: g.src, poster: g.poster, item: g.item, recipe: g.recipe, width: 1920, height: 1080 };
  });
}
