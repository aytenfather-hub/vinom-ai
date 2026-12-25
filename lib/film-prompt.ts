/**
 * Film Studio · the text a shot sends to the video model. The person's words first, then the camera sentence
 * (film.camera_combo), then the director's look (film.director_panel), then who is in it (@handle: the server turns it
 * into the character's name and saved description, film.cast). Everything after the person's words is fixed English,
 * so it costs nothing and never changes the price. Kept under the translator's 2000-character window.
 */
import { cameraSentence } from '@/lib/film-camera';
import { directorPhrase, mergeDirector } from '@/lib/film-director';
import type { FilmSettings, Shot, ShotType } from '@/components/film/types';

export const SHOT_PROMPT_MAX = 1900;

export interface CompileOpts {
  /** film.camera_combo on: the moves as one English sentence; off: the older «Camera: …» line in the person's language */
  combo: boolean;
  /** film.director_panel on: the look is added */
  director: boolean;
  /** the older camera line, localized (used only when combo is off) */
  legacyCameraLine?: string;
  /** handles of the characters in this shot (id → handle resolved by the caller) */
  handles: string[];
  /** the localized "Characters" label for the older line */
  charactersLabel?: string;
}

const FRAMING: Record<ShotType, string> = {
  establishing: 'Establishing shot', wide: 'Wide shot', medium: 'Medium shot', 'close-up': 'Close-up shot', 'extreme-close-up': 'Extreme close-up shot',
  'over-shoulder': 'Over-the-shoulder shot', pov: 'Point-of-view shot', reaction: 'Reaction shot', insert: 'Insert shot of a detail', 'two-shot': 'Two-shot of both characters',
};

export function compileShotPrompt(shot: Pick<Shot, 'prompt' | 'camera' | 'director' | 'shotType'>, settings: Pick<FilmSettings, 'director'>, o: CompileOpts): string {
  const parts: string[] = [shot.prompt.trim()];
  // the framing, unless the words already say it (the screenwriter writes it into the prompt)
  const framing = o.director && shot.shotType ? FRAMING[shot.shotType] : '';
  if (framing && !shot.prompt.toLowerCase().includes(framing.split(' ')[0].toLowerCase().replace(/-.*/, ''))) parts.push(`${framing}.`);
  if (o.combo) {
    const cam = cameraSentence(shot.camera);
    if (cam && !(shot.camera.length === 1 && shot.camera[0] === 'static' && /static|locked/i.test(shot.prompt))) parts.push(cam);
  } else if (o.legacyCameraLine) parts.push(o.legacyCameraLine);
  if (o.director) {
    const look = directorPhrase(mergeDirector(settings.director, shot.director));
    if (look) parts.push(look);
  }
  const handles = [...new Set(o.handles)].filter((h) => !new RegExp(`@${h}\\b`, 'i').test(shot.prompt));
  if (handles.length) parts.push(`${o.charactersLabel ?? 'Characters'}: ${handles.map((h) => `@${h}`).join(' ')}`);
  let out = parts.filter(Boolean).join('\n');
  if (out.length > SHOT_PROMPT_MAX) {
    // the person's words are cut first, never the look or the characters
    const rest = parts.slice(1).join('\n');
    out = `${shot.prompt.trim().slice(0, Math.max(200, SHOT_PROMPT_MAX - rest.length - 1))}\n${rest}`.slice(0, SHOT_PROMPT_MAX);
  }
  return out;
}
