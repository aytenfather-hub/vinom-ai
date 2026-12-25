import { getModel } from '@/lib/catalog/models';
import { MENTION_RE } from '@/lib/characters/prompt';

/**
 * Film Studio shot → an ordinary video generation. A shot is priced as `film.shot` (model × seconds × resolution),
 * which is the same number video.create gives with sound on (tested), so the shot runs through the one real video
 * path: same refunds, safety, storage and provider routing. The keyframe becomes the start frame; the film's
 * aspect ratio is kept when the model offers it.
 */
export interface ShotBody {
  tool: string;
  prompt?: string;
  params: Record<string, unknown>;
  inputs?: { kind: string; url: string; label?: string }[];
  [k: string]: unknown;
}

export function filmShotAsVideo<T extends ShotBody>(body: T): T {
  const p = body.params ?? {};
  const model = String(p.model ?? 'seedance-1-lite');
  const def = getModel(model);
  const wantAr = typeof p.aspectRatio === 'string' ? p.aspectRatio : '16:9';
  const aspectRatio = def?.aspectRatios.includes(wantAr) ? wantAr : def?.aspectRatios.includes('16:9') ? '16:9' : def?.aspectRatios[0] ?? '16:9';
  const keyframe = (body.inputs ?? []).find((i) => i.kind === 'image');
  return {
    ...body,
    tool: 'video.create',
    // film.shot is priced at the model's own (with-sound) rate; video.create defaults to silent, so sound is set to
    // keep the charge equal to the price shown (identical for models without a silent rate)
    params: { model, duration: Number(p.duration ?? 5), resolution: String(p.resolution ?? '720p'), aspectRatio, sound: true },
    inputs: keyframe ? [{ kind: 'image', url: keyframe.url, label: 'start' }] : undefined,
  };
}

/** Switch for customers: until it is on, only admins can run paid film stages (shots) on the real site. */
export const FILM_LIVE_FLAG = 'film.live';

/**
 * film.cast: "@sara walks in" → "Sara walks in" plus one line per character with their saved description, so a video
 * model (which takes no character photos) draws the same person in every shot. Lines the person already wrote stay.
 */
export function filmCastPrompt(prompt: string, chars: { handle: string; name: string; description: string }[]): string {
  const byHandle = new Map(chars.map((c) => [c.handle.toLowerCase(), c]));
  const text = prompt.replace(MENTION_RE, (m, h: string) => byHandle.get(h.toLowerCase())?.name ?? m)
    // the editor's own "Characters: …" line only listed handles: once they are names it says nothing new
    .split('\n').filter((l) => !/^\s*(characters|الشخصيات)\s*:/i.test(l) || /@/.test(l)).join('\n').trim();
  const lines = chars.map((c) => `${c.name}${c.description.trim() ? `: ${c.description.trim().slice(0, 300)}` : ''}. Keep ${c.name} looking exactly the same in every shot.`);
  return `${text}\n${chars.length > 1 ? 'Characters' : 'Main character'} — ${lines.join(' ')}`.slice(0, 3800);
}
