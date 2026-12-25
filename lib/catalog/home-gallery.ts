import table from '@/config/home-gallery-recipes.json';
import { getModel } from '@/lib/catalog/models';
import type { PendingOpts } from '@/lib/pending-prompt';

/**
 * How each real example on the home page was made: the exact prompt, model and settings of the VINOM generation
 * whose result is shown (read from the generations table, 2026-12-19). The clips were made in two steps (a FLUX
 * still, then Seedance Lite animated it), so "Try the same idea" sends the still's description followed by the
 * motion line as one text-to-video prompt, on the same model, ratio, resolution and length.
 */
export interface GalleryRecipe {
  kind: 'image' | 'video';
  model: string;
  prompt: string;
  ar: string;
  res: string;
  dur?: number;
  still?: string;
  motion?: string;
}

const recipes = table as Record<string, GalleryRecipe>;

export function galleryRecipe(src: string | undefined): GalleryRecipe | null {
  return (src && recipes[src]) || null;
}

export function recipeOpts(r: GalleryRecipe): PendingOpts {
  return { model: r.model, ar: r.ar, res: r.res, ...(r.dur ? { dur: String(r.dur) } : {}) };
}

export const recipeModelName = (r: GalleryRecipe) => getModel(r.model)?.name ?? r.model;
