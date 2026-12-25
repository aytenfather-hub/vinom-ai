// Film Studio — shared (client + server) types. No server imports here.

export const CAMERA_MOVES = ['static', 'dolly-in', 'dolly-out', 'orbit', 'crane', 'handheld', 'whip-pan', 'tracking', 'push-in', 'tilt-up', 'zoom', 'fpv'] as const;
export type CameraMove = (typeof CAMERA_MOVES)[number];
export const SHOT_DURATIONS = [3, 4, 5, 6, 8, 10, 12, 15] as const;
export const FILM_RESOLUTIONS = ['720p', '1080p', '4K'] as const;
export const FILM_ASPECTS = ['21:9', '16:9', '9:16'] as const;

export interface Shot {
  id: string;
  prompt: string;
  keyframe: string | null;
  /** generation id of a keyframe image being generated */
  keyframeGenId?: string | null;
  /** library file of the keyframe (sent as `asset:<id>`: signed links expire) */
  keyframeAsset?: string | null;
  camera: CameraMove[];
  duration: number;
  characters: string[];
  /** latest film.shot generation for this shot */
  genId?: string | null;
}
export interface Scene { id: string; title: string; shots: Shot[] }
export interface FilmSettings { model: string; resolution: '720p' | '1080p' | '4K'; aspectRatio: string }
export interface FilmExport { id: string; createdAt: string; durationMs: number; status: 'rendering' | 'done'; progress: number; clips: { url: string; poster?: string; duration: number }[]; totalSec: number }
export interface FilmData { scenes: Scene[]; settings: FilmSettings; export?: FilmExport | null }
export interface FilmProject {
  id: string;
  name: string;
  kind: 'film';
  coverUrl?: string;
  updatedAt: string;
  createdAt: string;
  demo?: boolean;
  data: FilmData;
}

/** Only the keys the pricing schema 'film.shot' accepts. */
export const shotParams = (s: Pick<Shot, 'duration'>, f: FilmSettings) => ({ model: f.model, duration: s.duration, resolution: f.resolution });
export const filmDuration = (d: FilmData) => d.scenes.reduce((n, sc) => n + sc.shots.reduce((m, s) => m + s.duration, 0), 0);
export const allShots = (d: FilmData) => d.scenes.flatMap((sc) => sc.shots.map((s) => ({ ...s, sceneId: sc.id })));
