import { getModel } from '@/lib/catalog/models';
import type { CameraMove, FilmData, Scene } from '@/components/film/types';

/**
 * Film Studio: idea → storyboard (free, no AI call, no credits). The idea is split into story beats; each beat is a
 * scene with one shot whose prompt carries the style, the camera move and the idea, and every shot gets the same
 * character (so the face stays the same across the film). The shots cost nothing until the person generates them,
 * one by one, each with its price shown first.
 */
export const STORY_LENGTHS = [15, 30, 60] as const;
export const STORY_STYLES = ['cinematic', 'documentary', 'anime', 'commercial'] as const;
export type StoryLength = (typeof STORY_LENGTHS)[number];
export type StoryStyle = (typeof STORY_STYLES)[number];
export type StoryAspect = '16:9' | '9:16' | '21:9';

const STYLE: Record<StoryStyle, { model: string; lead: string }> = {
  cinematic: { model: 'seedance-1-lite', lead: 'Cinematic film look, anamorphic lens, shallow depth of field, rich moody contrast' },
  documentary: { model: 'seedance-1-lite', lead: 'Handheld documentary footage, natural light, authentic textures, observational framing' },
  anime: { model: 'seedance-1-lite', lead: 'Hand-drawn anime style, vibrant cel shading, expressive dynamic framing' },
  commercial: { model: 'seedance-1-lite', lead: 'Polished commercial look, clean studio lighting, crisp focus, premium feel' },
};

const BEATS: { title: { en: string; ar: string }; camera: CameraMove; text: string }[] = [
  { title: { en: 'Establishing', ar: 'لقطة تأسيسية' }, camera: 'crane', text: 'wide establishing shot of the place, slow aerial push-in' },
  { title: { en: 'Introduce', ar: 'التعريف' }, camera: 'dolly-in', text: 'medium shot introducing the main subject, slow dolly forward' },
  { title: { en: 'Detail', ar: 'التفاصيل' }, camera: 'push-in', text: 'close-up on the key detail, rack focus' },
  { title: { en: 'Action', ar: 'الحركة' }, camera: 'tracking', text: 'tracking shot following the action, dynamic motion' },
  { title: { en: 'Emotion', ar: 'الإحساس' }, camera: 'handheld', text: 'close-up on a human reaction, soft warm light' },
  { title: { en: 'Closing', ar: 'الختام' }, camera: 'dolly-out', text: 'hero wide shot, slow pull-back, space for a title' },
];
const PLAN: Record<StoryLength, { beats: number[]; each: number }> = {
  15: { beats: [0, 3, 5], each: 5 },
  30: { beats: [0, 1, 2, 3, 4, 5], each: 5 },
  60: { beats: [0, 1, 2, 3, 4, 5], each: 10 },
};

/** the nearest length the model makes (Seedance: 5 or 10 s) */
const fitDuration = (model: string, want: number) => {
  const ds = getModel(model)?.durations ?? [];
  return ds.length ? ds.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a)) : want;
};

export interface StoryInput { idea: string; length: StoryLength; style: StoryStyle; aspect: StoryAspect; characterId?: string | null; locale: 'ar' | 'en' }

export function buildStoryboard(input: StoryInput, newId: (prefix: string) => string): FilmData {
  const st = STYLE[input.style];
  const plan = PLAN[input.length];
  const idea = input.idea.trim().replace(/\s+/g, ' ').slice(0, 600);
  const def = getModel(st.model);
  const resolution = (def?.resolutions.includes('720p') ? '720p' : def?.resolutions[0] ?? '720p') as FilmData['settings']['resolution'];
  const scenes: Scene[] = plan.beats.map((b, i) => {
    const beat = BEATS[b];
    return {
      id: newId('scn'),
      title: `${i + 1}. ${beat.title[input.locale]}`,
      shots: [{
        id: newId('sht'),
        prompt: `${st.lead}. ${beat.text}. ${idea}`.replace(/\.\.+/g, '.').slice(0, 1500),
        keyframe: null,
        camera: [beat.camera],
        duration: fitDuration(st.model, plan.each),
        characters: input.characterId ? [input.characterId] : [],
      }],
    };
  });
  return { scenes, settings: { model: st.model, resolution, aspectRatio: input.aspect }, export: null };
}
