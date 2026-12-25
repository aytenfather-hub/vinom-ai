/**
 * Film Studio · shot linking (flag film.chain_frames). The last frame of a finished shot becomes the start frame of
 * the next one, so the character, the place and the motion carry on without a cut. Pure rules only (the frame itself
 * is taken in the browser: components/film/chain-frame.ts). Shared by the browser and the server.
 */
import type { Scene, Shot } from '@/components/film/types';

type GenLite = { id: string; status: string; outputs?: { url: string }[] } | undefined;

/** shots in film order, each with the one before it (across scenes) and whether that one is in the same scene */
export function inOrder(scenes: Scene[]): { shot: Shot; prev: Shot | null; sameScene: boolean }[] {
  const flat = scenes.flatMap((s) => s.shots.map((shot, k) => ({ shot, first: k === 0 })));
  return flat.map((x, i) => ({ shot: x.shot, prev: i > 0 ? flat[i - 1].shot : null, sameScene: i > 0 && !x.first }));
}

/**
 * Linking is on for this shot: the person's own switch (`chain`), else on inside a scene and off at a new scene (a new
 * place should not start from the last place's frame). Never for the first shot, never over a frame the person chose.
 */
export const chainOn = (shot: Shot, prev: Shot | null, sameScene = true) => !!prev && (shot.chain ?? sameScene) && shot.keyframeFrom?.kind !== 'manual';

export type ChainState =
  /** no link: first shot, switched off, or the person's own frame */
  | { kind: 'off' }
  /** the previous shot is not ready: generating this one now would break the link */
  | { kind: 'waiting'; prevId: string; failed: boolean }
  /** the previous shot is ready but its last frame is not taken yet (or it was regenerated) */
  | { kind: 'extract'; prevId: string; genId: string; url: string }
  /** linked: the start frame is the previous shot's last frame */
  | { kind: 'linked'; genId: string }
  /** this shot was made from an older version of the previous shot */
  | { kind: 'stale'; genId: string };

export function chainState(shot: Shot, prev: Shot | null, gens: Map<string, NonNullable<GenLite>>, sameScene = true): ChainState {
  if (!prev || !chainOn(shot, prev, sameScene)) return { kind: 'off' };
  const pg = prev.genId ? gens.get(prev.genId) : undefined;
  const out = pg?.status === 'succeeded' ? pg.outputs?.[0]?.url : undefined;
  if (!pg || !out) return { kind: 'waiting', prevId: prev.id, failed: !!pg && (pg.status === 'failed' || pg.status === 'canceled') };
  const from = shot.keyframeFrom?.kind === 'chain' ? shot.keyframeFrom.genId : null;
  if (from === pg.id && shot.keyframe) return { kind: 'linked', genId: pg.id };
  // already generated from an older frame: keep it, say it is out of date (never a silent paid redo)
  const own = shot.genId ? gens.get(shot.genId) : undefined;
  if (own && (own.status === 'succeeded' || own.status === 'queued' || own.status === 'running')) return { kind: 'stale', genId: pg.id };
  return { kind: 'extract', prevId: prev.id, genId: pg.id, url: out };
}

/** "Generate all": a linked shot waits until the one before it is ready and its frame is taken */
export const readyToGenerate = (s: ChainState) => s.kind === 'off' || s.kind === 'linked' || s.kind === 'stale';

/** the time to grab: just before the end (some files end on a black or repeated frame) */
export const lastFrameTime = (duration: number) => (Number.isFinite(duration) && duration > 0 ? Math.max(0, duration - 0.06) : 0);
