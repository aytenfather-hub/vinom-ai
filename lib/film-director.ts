/**
 * Film Studio · director panel (flag film.director_panel). Every choice is a fixed English phrase added to the shot's
 * prompt, so it costs nothing and never changes the price (the price comes from model × seconds × resolution only).
 * Film-wide settings live in `settings.director`; a shot may override the camera and mood choices in `shot.director`.
 * Shared by the browser and the server (no server imports).
 */
export const GENRES = ['action', 'drama', 'horror', 'comedy', 'documentary', 'commercial', 'anime'] as const;
export const ERAS = ['1960s', '1970s', '1980s', '1990s', '2000s', '2010s', 'today'] as const;
export const BODIES = ['digital', 'film35', 'film16', 'film8', 'dv'] as const;
export const LENSES = ['spherical', 'anamorphic', 'vintage', 'ultrawide', 'macro'] as const;
export const FOCALS = [14, 24, 35, 50, 85, 135] as const;
export const APERTURES = ['f1.4', 'f2.8', 'f5.6', 'f11'] as const;
export const LIGHTS = ['golden', 'blue', 'neon', 'soft', 'harsh', 'backlit', 'candle', 'overcast'] as const;
export const MOODS = ['tense', 'warm', 'sad', 'joyful', 'mysterious', 'epic', 'calm', 'romantic'] as const;

export type Genre = (typeof GENRES)[number];
export type Era = (typeof ERAS)[number];
export type Body = (typeof BODIES)[number];
export type Lens = (typeof LENSES)[number];
export type Focal = (typeof FOCALS)[number];
export type Aperture = (typeof APERTURES)[number];
export type Light = (typeof LIGHTS)[number];
export type Mood = (typeof MOODS)[number];

/** Film-wide look. Every field is optional: an empty choice adds nothing. */
export interface FilmDirector { genre?: Genre | null; era?: Era | null; body?: Body | null; lens?: Lens | null; focal?: Focal | null; aperture?: Aperture | null; light?: Light | null; mood?: Mood | null }
/** What a single shot may change (null/undefined = as the film). */
export type ShotDirector = Pick<FilmDirector, 'lens' | 'focal' | 'aperture' | 'light' | 'mood'>;

const GENRE: Record<Genre, string> = {
  action: 'high-energy action film, kinetic blocking, punchy contrast',
  drama: 'grounded character drama, naturalistic performances, restrained framing',
  horror: 'unsettling horror film, deep shadows, cold desaturated tones, slow dread',
  comedy: 'bright lighthearted comedy, clean even light, playful timing',
  documentary: 'observational documentary footage, natural available light, authentic textures',
  commercial: 'premium commercial, polished studio lighting, crisp detail, aspirational feel',
  anime: 'hand-drawn anime style, cel shading, vivid colours, expressive framing',
};
const ERA: Record<Era, string> = {
  '1960s': '1960s film stock, soft Technicolor palette, gentle grain, period details',
  '1970s': '1970s film look, warm earthy colour grade, heavy grain, slight softness',
  '1980s': '1980s film stock, warm halation around highlights, visible grain, slightly faded colours',
  '1990s': '1990s 35mm look, natural colour, fine grain, practical lighting',
  '2000s': 'early 2000s look, cool teal-green grade, crisp digital-intermediate contrast',
  '2010s': '2010s digital cinema look, clean high dynamic range, teal and orange grade',
  today: 'contemporary high-end digital cinema, clean detail, modern colour science',
};
const BODY: Record<Body, string> = {
  digital: 'shot on a modern digital cinema camera',
  film35: 'shot on 35mm motion picture film',
  film16: 'shot on 16mm film, visible grain',
  film8: 'shot on Super 8 film, heavy grain, gate weave, soft edges',
  dv: 'shot on a 2000s DV camcorder, low resolution, video noise',
};
const LENS: Record<Lens, string> = {
  spherical: 'clean sharp spherical lens',
  anamorphic: 'anamorphic lens, oval bokeh, horizontal lens flares',
  vintage: 'vintage lens, soft glow, warm flares, gentle vignetting',
  ultrawide: 'ultra-wide lens, strong perspective, slight edge distortion',
  macro: 'macro lens, extreme close detail',
};
const APERTURE: Record<Aperture, string> = {
  'f1.4': 'f/1.4, very shallow depth of field, creamy background blur',
  'f2.8': 'f/2.8, shallow depth of field',
  'f5.6': 'f/5.6, moderate depth of field',
  f11: 'f/11, deep focus, everything sharp',
};
const LIGHT: Record<Light, string> = {
  golden: 'golden hour sunlight, long warm shadows',
  blue: 'blue hour light, cool soft ambience',
  neon: 'night, neon signs and wet reflections',
  soft: 'soft diffused interior light',
  harsh: 'harsh midday sun, hard shadows',
  backlit: 'strong backlight, rim light, silhouettes',
  candle: 'warm candlelight, flickering low light',
  overcast: 'overcast sky, flat soft daylight',
};
const MOOD: Record<Mood, string> = {
  tense: 'tense, suspenseful mood',
  warm: 'warm, intimate mood',
  sad: 'melancholic, quiet mood',
  joyful: 'joyful, uplifting mood',
  mysterious: 'mysterious, enigmatic mood',
  epic: 'epic, grand scale mood',
  calm: 'calm, peaceful mood',
  romantic: 'romantic, tender mood',
};

/** the older "style" of an idea film becomes a genre (old films keep working) */
export const STYLE_TO_GENRE: Record<string, Genre> = { cinematic: 'drama', documentary: 'documentary', anime: 'anime', commercial: 'commercial' };
/** film.script_v2: the idea's style becomes the film's director settings (the look is then added once, per shot) */
export const STYLE_TO_DIRECTOR: Record<string, FilmDirector> = {
  cinematic: { genre: 'drama', lens: 'anamorphic', aperture: 'f2.8' },
  documentary: { genre: 'documentary', body: 'digital' },
  anime: { genre: 'anime' },
  commercial: { genre: 'commercial', lens: 'spherical' },
};

const valid = <T extends string | number>(list: readonly T[], v: unknown): T | null => (list as readonly unknown[]).includes(v) ? (v as T) : null;

/** Only known values survive (a saved film or a request can carry anything). */
export function cleanDirector(d: unknown): FilmDirector {
  const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
  return {
    genre: valid(GENRES, o.genre), era: valid(ERAS, o.era), body: valid(BODIES, o.body), lens: valid(LENSES, o.lens),
    focal: valid(FOCALS, Number(o.focal)), aperture: valid(APERTURES, o.aperture), light: valid(LIGHTS, o.light), mood: valid(MOODS, o.mood),
  };
}

/** The film's choices with the shot's own on top. */
export function mergeDirector(film: FilmDirector | null | undefined, shot: ShotDirector | null | undefined): FilmDirector {
  const f = cleanDirector(film);
  const s = cleanDirector(shot);
  return { ...f, lens: s.lens ?? f.lens, focal: s.focal ?? f.focal, aperture: s.aperture ?? f.aperture, light: s.light ?? f.light, mood: s.mood ?? f.mood };
}

/** One English sentence for the video model ('' when nothing is chosen). Order: genre, era, camera, lens, light, mood. */
export function directorPhrase(d: FilmDirector): string {
  const c = cleanDirector(d);
  const lensBits = [c.lens ? LENS[c.lens] : '', c.focal ? `${c.focal}mm focal length` : '', c.aperture ? APERTURE[c.aperture] : ''].filter(Boolean).join(', ');
  const parts = [
    c.genre ? GENRE[c.genre] : '',
    c.era ? ERA[c.era] : '',
    c.body ? BODY[c.body] : '',
    lensBits,
    c.light ? LIGHT[c.light] : '',
    c.mood ? MOOD[c.mood] : '',
  ].filter(Boolean);
  return parts.length ? `${parts.join('. ')}.` : '';
}

/** how many choices are set (shown on the panel button) */
export const directorCount = (d: FilmDirector | null | undefined) => Object.values(cleanDirector(d)).filter((v) => v != null).length;
