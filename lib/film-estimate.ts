/**
 * Film Studio · the whole film's price before "Generate all" (flag film.cost_plan). For every video model the film
 * can use: the draft (480p, cheapest) and the final (the film's resolution, or the closest the model makes), each the
 * SUM of the server's own quote() per shot, so the number shown is the number charged (tested). Pure: the caller
 * passes its quote function (live prices and the person's plan on the server).
 */
import { DRAFT_RESOLUTION, FILM_RESOLUTIONS, type FilmSettings } from '@/components/film/types';

/** the models a film shot can use: real text/image-to-video generators (not lip-sync, upscale or dubbing tools) */
export const isFilmVideoModel = (m: { kind: string; comingSoon?: boolean; capabilities: string[]; slug: string }) =>
  m.kind === 'video' && !m.comingSoon && m.capabilities.includes('text-to-video');

export type QuoteFn = (params: { model: string; duration: number; resolution: string }) => { total: number; usd?: number };
export interface EstimateModel { slug: string; name: string; resolutions: string[]; available: boolean }
export interface EstimatePart { resolution: string; credits: number; perShot: number[] }
export interface EstimateRow {
  slug: string;
  name: string;
  available: boolean;
  /** 480p for the cheap first pass; null when the model makes no 480p */
  draft: EstimatePart | null;
  /** the film's own resolution (or the closest one the model makes) */
  final: EstimatePart | null;
  /** why final is null: the person's plan does not include that resolution, or the model has no price */
  finalBlocked?: 'resolution_locked' | 'unpriced';
}

/** the film's resolution when the model makes it, else the lowest film resolution it makes */
export function finalResolution(want: FilmSettings['resolution'], resolutions: string[]): string {
  if (!resolutions.length || resolutions.includes(want)) return want;
  // a model with no 720p+ that a film accepts (e.g. 480p/768p only) is final at its 480p
  return FILM_RESOLUTIONS.find((r) => resolutions.includes(r)) ?? (resolutions.includes(DRAFT_RESOLUTION) ? DRAFT_RESOLUTION : resolutions[resolutions.length - 1]);
}

function part(durations: number[], model: string, resolution: string, q: QuoteFn): EstimatePart {
  const perShot = durations.map((duration) => q({ model, duration, resolution }).total);
  return { resolution, credits: perShot.reduce((a, b) => a + b, 0), perShot };
}

const codeOf = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : '');

export function estimateFilm(durations: number[], settings: Pick<FilmSettings, 'model' | 'resolution'>, list: EstimateModel[], q: QuoteFn): EstimateRow[] {
  const rows = list.map((m): EstimateRow => {
    let draft: EstimatePart | null = null;
    let final: EstimatePart | null = null;
    let finalBlocked: EstimateRow['finalBlocked'];
    if (m.resolutions.includes(DRAFT_RESOLUTION)) {
      try { draft = part(durations, m.slug, DRAFT_RESOLUTION, q); } catch { draft = null; }
    }
    try {
      final = part(durations, m.slug, finalResolution(settings.resolution, m.resolutions), q);
    } catch (e) {
      finalBlocked = codeOf(e) === 'resolution_locked' ? 'resolution_locked' : 'unpriced';
    }
    return { slug: m.slug, name: m.name, available: m.available, draft, final, ...(finalBlocked ? { finalBlocked } : {}) };
  }).filter((r) => r.draft || r.final || r.finalBlocked === 'resolution_locked');
  // the film's own model first, then what can run now, then cheapest
  const key = (r: EstimateRow) => r.final?.credits ?? r.draft?.credits ?? Number.MAX_SAFE_INTEGER;
  return rows.sort((a, b) => Number(b.slug === settings.model) - Number(a.slug === settings.model) || Number(b.available) - Number(a.available) || key(a) - key(b));
}

/** the cheapest draft the person can run now (the "cheap draft first" suggestion) */
export const cheapestDraft = (rows: EstimateRow[]) =>
  rows.filter((r) => r.available && r.draft).sort((a, b) => a.draft!.credits - b.draft!.credits)[0] ?? null;
