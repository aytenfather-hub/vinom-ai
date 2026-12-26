import 'server-only';
import type { z } from 'zod';
import { newId } from '@/lib/server/db';
import { EnhanceError, featureOn, rewriteFilmShot, suggestFilmSfx, writeFilmScript, writeFilmScriptV2, type ScriptV2 } from '@/lib/server/gen/agents';
import { assumedCulture, cleanTitle, neutralizeCulture, overlap, PLAN_V2, scriptProblem, scriptProblemV2, storyboardFromScript, storyboardFromScriptV2, storyPlan, styleLead } from '@/lib/film-storyboard';
import { directorPhrase, STYLE_TO_DIRECTOR } from '@/lib/film-director';
import { cleanMoves } from '@/lib/film-camera';
import type { CameraMove, FilmData, ShotType } from '@/components/film/types';
import { createServiceClient } from '@/lib/supabase/admin';
import { liveOrAdmin } from '@/lib/server/gen/characters-gate';
import type { filmCreateSchema } from './film';

type StoryBody = NonNullable<z.infer<typeof filmCreateSchema>['storyboard']>;

/**
 * Switch film.ai_script: the idea is split into shots by the screenwriter (one call to the cheapest Claude model),
 * each with its own place, action and moment. A script that repeats itself gets one retry with the reason; a second
 * miss, a refusal, the spend cap or no key → null, and the caller builds the free template storyboard as before.
 * The customer pays nothing for it either way: shots are paid one by one when generated.
 */
/** the storyboard, plus the writer's short film title when it gave a usable one */
export type AiFilm = FilmData & { title?: string };

export async function aiStoryboard(who: string | { id: string; role?: string }, sb: StoryBody, locale: 'ar' | 'en'): Promise<AiFilm | null> {
  const user = typeof who === 'string' ? { id: who, role: undefined } : who;
  const userId = user.id;
  // film.script_v2 (admins always, customers once the switch is on): scenes of shots, up to three minutes
  if (await liveOrAdmin('film.script_v2', user).catch(() => false)) {
    const v2 = await aiStoryboardV2(userId, sb, locale);
    if (v2) return v2;
  }
  if (!(await featureOn('film.ai_script').catch(() => false))) return null;
  const plan = storyPlan(sb.length);
  let feedback: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    let script: Awaited<ReturnType<typeof writeFilmScript>>;
    try {
      script = await writeFilmScript(userId, { idea: sb.idea, shots: plan.shots, style: styleLead(sb.style), feedback });
    } catch (e) {
      console.warn('[film-script] template used:', e instanceof Error ? e.message : e);
      return null;
    }
    const problem = scriptProblem(script.shots, plan.shots);
    if (!problem) return storyboardFromScript({ ...sb, locale }, script.shots, newId);
    console.warn('[film-script] rejected, attempt', attempt + 1, ':', problem.slice(0, 120));
    feedback = `Your previous script was rejected: ${problem} Write the whole script again.`;
  }
  return null;
}

/** the saved character the person picked for the film (their own, ready), for the writer's cast */
async function mainCharacter(userId: string, id: string | null | undefined) {
  if (!id) return null;
  const { data } = await createServiceClient().from('characters').select('name, description, status').eq('user_id', userId).eq('id', id).maybeSingle();
  return data && data.status === 'ready' ? { name: data.name as string, description: (data.description as string | null) ?? '' } : null;
}

/**
 * Screenwriter v2: the idea as scenes of shots (an establishing shot, then closer coverage), each scene in its own place,
 * the cast described with the same words in every shot. One retry with the reason; then null (the caller tries v1, then
 * the free template). Never more than two calls.
 */
export async function aiStoryboardV2(userId: string, sb: StoryBody, locale: 'ar' | 'en'): Promise<AiFilm | null> {
  const plan = PLAN_V2[sb.length];
  const director = STYLE_TO_DIRECTOR[sb.style] ?? null;
  const look = directorPhrase(director ?? {});
  const main = await mainCharacter(userId, sb.characterId).catch(() => null);
  let feedback: string | undefined;
  for (let attempt = 0; attempt < 3; attempt++) {
    let script: Awaited<ReturnType<typeof writeFilmScriptV2>>;
    try {
      script = await writeFilmScriptV2(userId, { idea: sb.idea, scenes: plan.scenes, perScene: plan.perScene, look, mainCharacter: main, feedback });
    } catch (e) {
      console.warn('[film-script-v2] template used:', e instanceof Error ? e.message : e);
      return null;
    }
    // owner rule: no nationality, ethnicity or local dress the idea did not state (the language alone says nothing)
    const assumed = assumedCulture(sb.idea, [...script.cast.map((c) => c.description), ...script.scenes.flatMap((sc) => sc.shots.map((x) => x.prompt))]);
    const problem = scriptProblemV2(script, plan)
      ?? (assumed.length && attempt < 2 ? `The idea never says where the people are from or what traditional dress they wear, but you added: ${assumed.join(', ')}. Use neutral everyday clothes and no nationality.` : null);
    if (!problem) {
      const safe = assumed.length ? neutralScript(sb.idea, script) : script;
      const data = storyboardFromScriptV2({ ...sb, locale }, safe, newId, cleanMoves, director);
      const title = cleanTitle(locale === 'ar' ? script.film_title_ar : script.film_title_en);
      return title ? { ...data, title } : data;
    }
    console.warn('[film-script-v2] rejected, attempt', attempt + 1, ':', problem.slice(0, 120));
    feedback = `Your previous script was rejected: ${problem} Write the whole script again.`;
  }
  return null;
}

/** the writer kept adding a nationality or local dress three times: the same script with those words made neutral */
function neutralScript(idea: string, s: ScriptV2): ScriptV2 {
  return {
    ...s,
    cast: s.cast.map((c) => ({ ...c, description: neutralizeCulture(idea, c.description) })),
    scenes: s.scenes.map((sc) => ({ ...sc, shots: sc.shots.map((x) => ({ ...x, prompt: neutralizeCulture(idea, x.prompt) })) })),
  };
}

// ---------------------------------------------------------------- rewrite one shot (film.script_v2)
type RewriteResult = { ok: true; shot: { prompt: string; camera: CameraMove[]; shotType: ShotType | null } } | { ok: false; status: number; code: string };

function neighbours(d: FilmData, shotId: string) {
  const flat = d.scenes.flatMap((sc) => sc.shots.map((s) => ({ s, sc })));
  const i = flat.findIndex((x) => x.s.id === shotId);
  if (i < 0) return null;
  return { cur: flat[i], before: flat[i - 1]?.s ?? null, after: flat[i + 1]?.s ?? null };
}

export async function rewriteShotReal(userId: string, d: FilmData, shotId: string, note?: string): Promise<RewriteResult> {
  const n = neighbours(d, shotId);
  if (!n) return { ok: false, status: 404, code: 'shot_not_found' };
  const ids = d.settings.cast ?? [];
  const { data } = ids.length ? await createServiceClient().from('characters').select('name, description').eq('user_id', userId).in('id', ids) : { data: [] };
  const cast = (data ?? []).map((c) => ({ name: c.name as string, description: (c.description as string | null) ?? '' }));
  let extra = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    let shot: Awaited<ReturnType<typeof rewriteFilmShot>>;
    try {
      shot = await rewriteFilmShot(userId, { cast, location: n.cur.sc.location ?? n.cur.sc.title, sceneTitle: n.cur.sc.title, before: n.before?.prompt ?? null, after: n.after?.prompt ?? null, current: n.cur.s.prompt, note: [note, extra].filter(Boolean).join(' ') || undefined });
    } catch (e) {
      return { ok: false, status: e instanceof EnhanceError && e.code === 'spend_cap' ? 503 : 502, code: 'writer_unavailable' };
    }
    const same = [n.cur.s.prompt, n.before?.prompt, n.after?.prompt].filter((x): x is string => !!x).some((p) => overlap(p, shot.prompt) >= 0.6);
    if (!same || note) {
      const camera = cleanMoves(shot.camera);
      return { ok: true, shot: { prompt: shot.prompt.trim().slice(0, 1500), camera: camera.length ? camera : ['static'], shotType: shot.shot_type } };
    }
    extra = 'Your previous version was almost the same as the current shot or a neighbour: change the framing, the action or the moment.';
  }
  return { ok: false, status: 502, code: 'writer_unavailable' };
}

/** demo mode (no Claude): a different framing of the same shot, so the editor's flow can be tried without money */
export function rewriteShotDemo(d: FilmData, shotId: string, note?: string): RewriteResult {
  const n = neighbours(d, shotId);
  if (!n) return { ok: false, status: 404, code: 'shot_not_found' };
  const types: ShotType[] = ['wide', 'close-up', 'over-shoulder', 'reaction', 'insert', 'pov'];
  const next = types[(types.indexOf((n.cur.s.shotType ?? 'wide') as ShotType) + 1) % types.length];
  const base = n.cur.s.prompt.replace(/^(Wide|Close-up|Over-the-shoulder|Reaction|Insert|POV) shot[:,.]\s*/i, '');
  const label: Record<string, string> = { wide: 'Wide shot', 'close-up': 'Close-up shot', 'over-shoulder': 'Over-the-shoulder shot', reaction: 'Reaction shot', insert: 'Insert shot', pov: 'POV shot' };
  return { ok: true, shot: { prompt: `${label[next]}: ${base}${note ? ` (${note})` : ''}`.slice(0, 1500), camera: next === 'close-up' ? ['push-in'] : next === 'wide' ? ['crane'] : ['handheld'], shotType: next } };
}

// ---------------------------------------------------------------- film.sfx: a suggested sound for each shot
export type SfxSuggestResult = { ok: true; items: { shotId: string; text: string; prompt: string }[] } | { ok: false; status: number; code: string };

const sfxShots = (d: FilmData, only?: string[]) => d.scenes.flatMap((sc) => sc.shots
  .filter((s) => (!only || only.includes(s.id)) && s.prompt.trim())
  .map((s) => ({ id: s.id, scene: [sc.title, sc.location].filter(Boolean).join(' — '), picture: s.prompt, sec: s.duration })));

/** The writer's suggestions (the customer's language + the English for the sound model). Nothing is turned on here. */
export async function suggestSfxReal(userId: string, d: FilmData, locale: 'ar' | 'en', only?: string[]): Promise<SfxSuggestResult> {
  const shots = sfxShots(d, only);
  if (!shots.length) return { ok: false, status: 409, code: 'no_shots' };
  try {
    const out = await suggestFilmSfx(userId, shots, locale);
    return { ok: true, items: out.map((x) => ({ shotId: x.id, text: x.label, prompt: x.sound })) };
  } catch (e) {
    return { ok: false, status: e instanceof EnhanceError && e.code === 'spend_cap' ? 503 : 502, code: 'writer_unavailable' };
  }
}

/** demo mode (no Claude): a sound picked from words in the shot, so the flow can be tried without money */
const DEMO_SFX: [RegExp, { ar: string; en: string; prompt: string }][] = [
  [/rain|storm|wet/i, { ar: 'مطر على الشباك', en: 'Rain on a window', prompt: 'Steady rain falling on a window pane, soft drops and distant thunder' }],
  [/sea|ocean|wave|beach|shore/i, { ar: 'موج البحر', en: 'Sea waves', prompt: 'Gentle sea waves rolling onto a sandy shore, light wind' }],
  [/desert|sand|dune/i, { ar: 'ريح في الصحرا', en: 'Desert wind', prompt: 'Dry desert wind blowing over sand dunes, faint sand hiss' }],
  [/forest|tree|garden|plant|leaf|grass/i, { ar: 'عصافير وريح خفيفة', en: 'Birds and a light breeze', prompt: 'Birds chirping in trees, light breeze through leaves' }],
  [/street|city|car|traffic|market/i, { ar: 'زحمة شارع', en: 'Street ambience', prompt: 'Busy city street ambience, cars passing, distant chatter without words' }],
  [/door|room|house|home|kitchen/i, { ar: 'باب خشب بيتفتح', en: 'A wooden door opening', prompt: 'Old wooden door slowly creaking open in a quiet room' }],
  [/walk|step|run|road|path/i, { ar: 'خطوات على تراب', en: 'Footsteps on gravel', prompt: 'Footsteps walking on gravel, steady pace' }],
];
export function suggestSfxDemo(d: FilmData, locale: 'ar' | 'en', only?: string[]): SfxSuggestResult {
  const shots = sfxShots(d, only);
  if (!shots.length) return { ok: false, status: 409, code: 'no_shots' };
  return { ok: true, items: shots.map((s) => {
    const hit = DEMO_SFX.find(([re]) => re.test(s.picture))?.[1] ?? { ar: 'جو هادي في المكان', en: 'Quiet room tone', prompt: 'Quiet natural room ambience, soft air' };
    return { shotId: s.id, text: hit[locale], prompt: hit.prompt };
  }) };
}
