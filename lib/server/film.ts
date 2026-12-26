import 'server-only';
import { z } from 'zod';
import { LINE_MAX_CHARS, SFX_TEXT_MAX, NARRATION_MODELS } from '@/lib/film-audio';
import { getDb, newId, nowIso } from './db';
import { owned } from './http';
import { isRealData } from '@/lib/env';
import { pickImage } from '@/lib/samples';
import type { Project } from '@/lib/types';
import { buildStoryboard, shortTitle, STORY_STYLES } from '@/lib/film-storyboard';
import { APERTURES, BODIES, ERAS, FOCALS, GENRES, LENSES, LIGHTS, MOODS, type Focal } from '@/lib/film-director';
import { CAMERA_MOVES, DRAFT_RESOLUTION, FILM_ASPECTS, FILM_RESOLUTIONS, SHOT_TYPES, type FilmData, type FilmExport, type FilmProject, type Scene } from '@/components/film/types';

type Loc = 'en' | 'ar';
export const locOf = (v: unknown): Loc => (v === 'ar' ? 'ar' : 'en');

const STARTER: Record<Loc, { scenes: { title: string; shots: { prompt: string; camera: (typeof CAMERA_MOVES)[number][]; duration: number }[] }[] }> = {
  en: {
    scenes: [
      { title: 'Opening — the desert at dawn', shots: [
        { prompt: 'Extreme wide shot of endless golden dunes at dawn, a lone figure on the ridge, haze in the air', camera: ['crane'], duration: 5 },
        { prompt: 'Close-up of a weathered hand letting sand slip through the fingers, warm backlight', camera: ['dolly-in'], duration: 4 },
      ] },
      { title: 'The journey', shots: [
        { prompt: 'Tracking shot beside a rider crossing the dunes, long shadow, dust trailing behind', camera: ['tracking'], duration: 6 },
        { prompt: 'Low angle of the rider stopping at the top of a dune, wind pulling the scarf', camera: ['orbit'], duration: 5 },
      ] },
    ],
  },
  ar: {
    scenes: [
      { title: 'الافتتاحية — الصحراء عند الفجر', shots: [
        { prompt: 'لقطة واسعة جداً لكثبان ذهبية لا نهاية لها عند الفجر، وشخص وحيد على القمة، وضباب خفيف في الهواء', camera: ['crane'], duration: 5 },
        { prompt: 'لقطة قريبة ليد متعبة تترك الرمل ينساب بين الأصابع، إضاءة خلفية دافئة', camera: ['dolly-in'], duration: 4 },
      ] },
      { title: 'الرحلة', shots: [
        { prompt: 'لقطة تتبّع بجانب فارس يعبر الكثبان، ظل طويل وغبار يتطاير خلفه', camera: ['tracking'], duration: 6 },
        { prompt: 'زاوية منخفضة للفارس يتوقف أعلى الكثيب، والريح تشد وشاحه', camera: ['orbit'], duration: 5 },
      ] },
    ],
  },
};

export function starterFilm(locale: Loc, empty = false): FilmData {
  const scenes: Scene[] = empty
    ? [{ id: newId('scn'), title: locale === 'ar' ? 'المشهد 1' : 'Scene 1', shots: [{ id: newId('sht'), prompt: '', keyframe: null, camera: ['static'], duration: 5, characters: [] }] }]
    : STARTER[locale].scenes.map((sc) => ({
        id: newId('scn'), title: sc.title,
        shots: sc.shots.map((s) => { const id = newId('sht'); return { id, prompt: s.prompt, keyframe: pickImage('21:9', id).file, camera: s.camera, duration: s.duration, characters: [] }; }),
      }));
  return { scenes, settings: { model: 'kling-2-5-turbo', resolution: '1080p', aspectRatio: '21:9' } /* Kling 2.5 Turbo Pro makes 1080p only */, export: null };
}

export function ensureFilm(p: Project, locale: Loc): FilmData {
  if (!p.data || !Array.isArray((p.data as Partial<FilmData>).scenes)) p.data = starterFilm(locale) as unknown as Record<string, unknown>;
  return p.data as unknown as FilmData;
}

export function refreshFilmExport(e: FilmExport | null | undefined) {
  if (!e || e.status === 'done') return;
  const p = Math.min(1, (Date.now() - Date.parse(e.createdAt)) / e.durationMs);
  if (p >= 1) { e.status = 'done'; e.progress = 100; } else e.progress = Math.round(p * 99);
}

export function toFilmProject(p: Project, locale: Loc): FilmProject {
  const data = ensureFilm(p, locale);
  refreshFilmExport(data.export);
  return { id: p.id, name: p.name, kind: 'film', coverUrl: p.coverUrl, updatedAt: p.updatedAt, createdAt: p.createdAt, demo: p.demo, data };
}

export async function loadFilm(user: { id: string }, params: Promise<{ id: string }>): Promise<Project | null> {
  const { id } = await params;
  const p = getDb().projects.get(id);
  return owned(p, user) && p.kind === 'film' ? p : null;
}

// ------------------------------------------------------------------ validation
const directorSchema = z.object({
  genre: z.enum(GENRES).nullable().optional(), era: z.enum(ERAS).nullable().optional(), body: z.enum(BODIES).nullable().optional(),
  lens: z.enum(LENSES).nullable().optional(), focal: z.custom<Focal>((v) => (FOCALS as readonly unknown[]).includes(v), 'focal').nullable().optional(),
  aperture: z.enum(APERTURES).nullable().optional(), light: z.enum(LIGHTS).nullable().optional(), mood: z.enum(MOODS).nullable().optional(),
});
const shotSchema = z.object({
  id: z.string().max(64),
  prompt: z.string().max(1500),
  // a link (≤ 2048); the demo (no storage) keeps uploads as data: images, so those may be longer there only
  keyframe: z.string().refine((v) => v.length <= 2048 || (!isRealData() && v.startsWith('data:image/') && v.length <= 3_000_000), 'Too big: expected string to have <=2048 characters').nullable(),
  keyframeGenId: z.string().max(64).nullable().optional(),
  keyframeAsset: z.string().max(64).nullable().optional(),
  camera: z.array(z.enum(CAMERA_MOVES)).max(4),
  duration: z.number().int().min(3).max(15),
  characters: z.array(z.string().max(64)).max(6),
  genId: z.string().max(64).nullable().optional(),
  // film parity (phase 1): every field optional, so older films and clients keep working
  chain: z.boolean().optional(),
  keyframeFrom: z.union([z.object({ kind: z.literal('manual') }), z.object({ kind: z.literal('chain'), genId: z.string().max(64) })]).nullable().optional(),
  director: directorSchema.nullable().optional(),
  shotType: z.enum(SHOT_TYPES).nullable().optional(),
});
export const filmPatchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  scenes: z.array(z.object({ id: z.string().max(64), title: z.string().max(120), location: z.string().max(200).optional(), shots: z.array(shotSchema).max(30) })).min(1).max(20).optional(),
  settings: z.object({
    model: z.string().max(40), resolution: z.enum([DRAFT_RESOLUTION, ...FILM_RESOLUTIONS]), aspectRatio: z.enum(FILM_ASPECTS),
    director: directorSchema.nullable().optional(),
    cast: z.array(z.string().max(64)).max(3).optional(),
    join: z.object({ title: z.boolean(), end: z.boolean(), endText: z.string().max(60).optional(), fades: z.boolean() }).optional(),
  }).optional(),
  /** film.audio: the film's sound (music, narrator lines by scene, levels, on-screen words) */
  audio: z.object({
    music: z.object({ prompt: z.string().max(600), genId: z.string().max(64).nullable().optional(), sec: z.number().min(0).max(600).optional() }).nullable().optional(),
    voice: z.string().max(40).optional(),
    voiceModel: z.enum(NARRATION_MODELS).optional(),
    lines: z.record(z.string().max(64), z.object({ text: z.string().max(LINE_MAX_CHARS), genId: z.string().max(64).nullable().optional() })).optional()
      .refine((l) => !l || Object.keys(l).length <= 20, 'Too many lines'),
    levels: z.object({ shots: z.number().int().min(0).max(100), music: z.number().int().min(0).max(100), voice: z.number().int().min(0).max(100), sfx: z.number().int().min(0).max(100).optional() }).optional(),
    subtitles: z.boolean().optional(),
    /** film.sfx: a sound effect per shot (by shot id), off until the customer turns it on */
    sfx: z.record(z.string().max(64), z.object({
      on: z.boolean(), text: z.string().max(SFX_TEXT_MAX), prompt: z.string().max(600).nullable().optional(), genId: z.string().max(64).nullable().optional(),
    })).optional().refine((l) => !l || Object.keys(l).length <= 60, 'Too many sound effects'),
  }).nullable().optional(),
});
export const filmCreateSchema = z.object({
  name: z.string().trim().max(80).optional(), starter: z.boolean().optional(), locale: z.enum(['en', 'ar']).optional(),
  /** idea → storyboard (flag film.storyboard): free, no AI call */
  storyboard: z.object({
    idea: z.string().trim().min(3).max(600),
    length: z.union([z.literal(15), z.literal(30), z.literal(60), z.literal(180)]), // 180: film.script_v2 only
    style: z.enum(STORY_STYLES),
    aspect: z.enum(['16:9', '9:16', '21:9']),
    characterId: z.string().max(64).nullable().optional(),
  }).optional(),
});
/** a new film's first content: the storyboard from the idea, the sample film, or one empty shot */
export function initialFilm(b: z.infer<typeof filmCreateSchema>, locale: Loc): FilmData {
  if (b.storyboard) return buildStoryboard({ ...b.storyboard, locale }, newId);
  return starterFilm(locale, !b.starter);
}
/** a film name from the idea's first words */
/** a film's name from its idea: short and complete (it used to be the first 6 words, cut mid-sentence) */
export const ideaName = (idea: string) => shortTitle(idea);

/** Mock "combine shots" render: uses the caller's own succeeded film.shot generations, in storyboard order. */
export function startFilmExport(userId: string, d: FilmData): FilmExport | { error: string } {
  const db = getDb();
  const clips: FilmExport['clips'] = [];
  for (const sc of d.scenes) for (const s of sc.shots) {
    const g = s.genId ? db.generations.get(s.genId) : undefined;
    if (!g || g.userId !== userId || g.status !== 'succeeded' || !g.outputs[0]) continue;
    clips.push({ url: g.outputs[0].url, poster: g.outputs[0].thumbUrl, duration: s.duration });
  }
  if (!clips.length) return { error: 'no_shots' };
  const totalSec = clips.reduce((n, c) => n + c.duration, 0);
  const e: FilmExport = { id: newId('fex'), createdAt: nowIso(), durationMs: 4000 + clips.length * 900, status: 'rendering', progress: 0, clips, totalSec };
  d.export = e;
  return e;
}
