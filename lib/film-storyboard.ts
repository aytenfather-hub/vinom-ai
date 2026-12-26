import { getModel } from '@/lib/catalog/models';
import { SHOT_TYPES, type CameraMove, type FilmData, type Scene, type Shot } from '@/components/film/types';

/**
 * Film Studio: idea → storyboard (free, no AI call, no credits). The idea is split into story beats; each beat is a
 * scene with one shot whose prompt carries the style, the camera move and the idea, and every shot gets the same
 * character (so the face stays the same across the film). The shots cost nothing until the person generates them,
 * one by one, each with its price shown first.
 */
export const STORY_LENGTHS = [15, 30, 60] as const;
/** film.script_v2 adds three minutes */
export const STORY_LENGTHS_V2 = [15, 30, 60, 180] as const;
export const STORY_STYLES = ['cinematic', 'documentary', 'anime', 'commercial'] as const;
export type StoryLength = (typeof STORY_LENGTHS_V2)[number];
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
  // the free template for three minutes (when the screenwriter is not available): the six beats three times
  180: { beats: [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5], each: 10 },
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

// ---------------------------------------------------------------- AI screenwriter (flag film.ai_script)
/** One shot as the screenwriter writes it (lib/server/gen/agents.ts writeFilmScript). */
export interface ScriptShotIn { title_ar: string; title_en: string; place: string; action: string; moment: string; camera: CameraMove; prompt: string }

/** how many shots a length makes, and the seconds each (the same plan as the template) */
export const storyPlan = (length: StoryLength) => ({ shots: PLAN[length].beats.length, each: PLAN[length].each });
export const styleLead = (style: StoryStyle) => STYLE[style].lead;

const STOP = new Set(['the', 'and', 'with', 'from', 'into', 'onto', 'over', 'under', 'his', 'her', 'their', 'its', 'for', 'while', 'then', 'that', 'this', 'are', 'was', 'near', 'through', 'shot', 'scene', 'camera']);
const words = (s: string) => new Set(s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
/** share of words two texts have in common (0 = nothing in common, 1 = the same words) */
export function overlap(a: string, b: string): number {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 1;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / (A.size + B.size - n);
}

/**
 * The owner's rule: every shot is a different place, action and moment, not the same description again.
 * Returns why not (for one retry with this feedback), or null when the script passes.
 */
export function scriptProblem(shots: ScriptShotIn[], want: number): string | null {
  if (shots.length !== want) return `Write exactly ${want} shots (you wrote ${shots.length}).`;
  for (const s of shots) if (!s.prompt.trim() || !s.place.trim() || !s.action.trim() || !s.moment.trim()) return 'Every shot needs a place, an action, a moment and a prompt.';
  for (let i = 0; i < shots.length; i++) for (let j = i + 1; j < shots.length; j++) {
    const a = shots[i], b = shots[j];
    const tag = `Shots ${i + 1} and ${j + 1}`;
    if (overlap(a.place, b.place) >= 0.75) return `${tag} are in the same place ("${a.place}"). Give each shot its own place.`;
    if (overlap(a.action, b.action) >= 0.5) return `${tag} show the same action. Give each shot its own action.`;
    if (overlap(a.moment, b.moment) >= 0.75) return `${tag} are the same moment. Move the story forward in each shot.`;
    if (overlap(a.prompt, b.prompt) >= 0.6) return `${tag} have nearly the same description. Make each one different.`;
  }
  return null;
}

/** share of a phrase's words that are already in the look sentence (1 = it only repeats the look) */
const inLook = (phrase: string, look: Set<string>) => {
  const w = [...words(phrase)];
  return w.length ? w.filter((x) => look.has(x)).length / w.length : 0;
};
/**
 * The server puts the look sentence once at the start of every shot; the writer sometimes repeats it inside its own
 * text, alone ("Cinematic anamorphic look, shallow depth of field.") or before real content ("…rich moody contrast,
 * cool blue dusk light"). Drops every comma-separated phrase that only repeats the look, keeps everything else.
 */
export function dropRepeatedLook(prompt: string, lead: string): string {
  const look = words(lead);
  const out: string[] = [];
  for (const sentence of prompt.trim().split(/(?<=[.!?])\s+/)) {
    const end = /[.!?]$/.test(sentence) ? sentence.slice(-1) : '';
    const parts = (end ? sentence.slice(0, -1) : sentence).split(',').map((p) => p.trim()).filter(Boolean);
    const kept = parts.filter((p) => inLook(p, look) < 0.6);
    if (!kept.length) continue;
    let text = kept.join(', ');
    if (kept[0] !== parts[0]) text = text.charAt(0).toUpperCase() + text.slice(1);
    out.push(text + (end || '.'));
  }
  return out.join(' ');
}

/** The storyboard from a script that passed scriptProblem: same settings, durations and character as the template. */
export function storyboardFromScript(input: StoryInput, shots: ScriptShotIn[], newId: (prefix: string) => string): FilmData {
  const base = buildStoryboard(input, newId); // model, resolution, aspect, durations: exactly as the template
  const lead = STYLE[input.style].lead;
  const each = base.scenes[0]?.shots[0]?.duration ?? PLAN[input.length].each;
  return {
    ...base,
    scenes: shots.map((s, i) => ({
      id: newId('scn'),
      title: `${i + 1}. ${(input.locale === 'ar' ? s.title_ar : s.title_en).trim().slice(0, 60)}`,
      shots: [{
        id: newId('sht'),
        prompt: `${lead}. ${dropRepeatedLook(s.prompt, lead)}`.replace(/\.\.+/g, '.').slice(0, 1500), // the look once
        keyframe: null,
        camera: [s.camera],
        duration: each,
        characters: input.characterId ? [input.characterId] : [],
      }],
    })),
  };
}

// ---------------------------------------------------------------- screenwriter v2 (flag film.script_v2)
/** scenes × shots: 15 s = 1×3, 30 s = 2×3, 60 s = 4×3, 3 min = 12×3, about 5 s a shot */
export const PLAN_V2: Record<StoryLength, { scenes: number; perScene: number; each: number }> = {
  15: { scenes: 1, perScene: 3, each: 5 },
  30: { scenes: 2, perScene: 3, each: 5 },
  60: { scenes: 4, perScene: 3, each: 5 },
  180: { scenes: 12, perScene: 3, each: 5 },
};

export interface ScriptV2ShotIn { shot_type: string; action: string; cast_in_shot: string[]; camera: CameraMove[]; prompt: string }
export interface ScriptV2In { cast: { name: string; description: string }[]; scenes: { title_ar: string; title_en: string; location: string; time: string; shots: ScriptV2ShotIn[] }[] }

/** share of `desc`'s words that the prompt repeats (the cast rule: same words in every shot they are in) */
export const sharedWords = (desc: string, prompt: string) => {
  const d = [...words(desc)];
  if (!d.length) return 1;
  const p = words(prompt);
  return d.filter((w) => p.has(w)).length / d.length;
};

/**
 * The rules for a v2 script. Returns why not (sent back once), or null.
 * - the right number of scenes and shots; nothing empty
 * - every scene in its own place
 * - inside a scene: different shot types (at least two) and different actions
 * - no two shots in the whole film with nearly the same description
 * - a cast member's description words are repeated in every shot they are in
 */
export function scriptProblemV2(s: ScriptV2In, plan: { scenes: number; perScene: number }): string | null {
  if (s.scenes.length !== plan.scenes) return `Write exactly ${plan.scenes} scenes (you wrote ${s.scenes.length}).`;
  for (const [i, sc] of s.scenes.entries()) {
    if (sc.shots.length !== plan.perScene) return `Scene ${i + 1} needs exactly ${plan.perScene} shots (it has ${sc.shots.length}).`;
    if (!sc.location.trim() || !sc.title_ar.trim() || !sc.title_en.trim()) return `Scene ${i + 1} needs a location and titles.`;
    for (const sh of sc.shots) if (!sh.prompt.trim() || !sh.action.trim()) return `Every shot needs an action and a prompt (scene ${i + 1}).`;
    if (plan.perScene > 1 && new Set(sc.shots.map((x) => x.shot_type)).size < 2) return `Scene ${i + 1} uses one shot type for every shot. Cover it like a film crew: wide, medium, close-up, reaction.`;
    for (let a = 0; a < sc.shots.length; a++) for (let b = a + 1; b < sc.shots.length; b++)
      if (overlap(sc.shots[a].action, sc.shots[b].action) >= 0.5) return `Scene ${i + 1}, shots ${a + 1} and ${b + 1} show the same action. Move the story forward.`;
  }
  for (let a = 0; a < s.scenes.length; a++) for (let b = a + 1; b < s.scenes.length; b++)
    if (overlap(s.scenes[a].location, s.scenes[b].location) >= 0.75) return `Scenes ${a + 1} and ${b + 1} are in the same place ("${s.scenes[a].location}"). Give each scene its own place.`;
  const flat = s.scenes.flatMap((sc, i) => sc.shots.map((sh, k) => ({ sh, tag: `${i + 1}.${k + 1}` })));
  for (let a = 0; a < flat.length; a++) for (let b = a + 1; b < flat.length; b++)
    if (overlap(flat[a].sh.prompt, flat[b].sh.prompt) >= 0.6) return `Shots ${flat[a].tag} and ${flat[b].tag} have nearly the same description. Make each one different.`;
  for (const { sh, tag } of flat) for (const name of sh.cast_in_shot) {
    const c = s.cast.find((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase());
    if (c && sharedWords(c.description, sh.prompt) < 0.4) return `Shot ${tag} shows ${c.name} but does not repeat their description ("${c.description.slice(0, 80)}"). Use the same words in every shot they are in.`;
  }
  return null;
}

/** The storyboard from a v2 script that passed: scenes with their place, shots with type and up to three moves,
 *  linked to the shot before (film.chain_frames), the look in settings.director (added once, when the shot is sent). */
export function storyboardFromScriptV2(input: StoryInput, s: ScriptV2In, newId: (prefix: string) => string, cleanMoves: (m: unknown) => CameraMove[], director: FilmData['settings']['director']): FilmData {
  const base = buildStoryboard(input, newId);
  const each = fitDuration(base.settings.model, PLAN_V2[input.length].each);
  return {
    ...base,
    settings: { ...base.settings, director, cast: input.characterId ? [input.characterId] : [] },
    scenes: s.scenes.map((sc, i) => ({
      id: newId('scn'),
      title: `${i + 1}. ${(input.locale === 'ar' ? sc.title_ar : sc.title_en).trim().slice(0, 60)}`,
      location: sc.location.trim().slice(0, 200),
      shots: sc.shots.map((sh, k) => ({
        id: newId('sht'),
        prompt: sh.prompt.trim().replace(/\s+/g, ' ').slice(0, 1500),
        keyframe: null,
        camera: (() => { const m = cleanMoves(sh.camera); return m.length ? m : ['static' as CameraMove]; })(),
        duration: each,
        characters: input.characterId ? [input.characterId] : [],
        shotType: (SHOT_TYPE_SET.has(sh.shot_type) ? sh.shot_type : null) as Shot['shotType'],
        chain: k > 0, // inside a scene the shots carry on; a new scene is a new place, so it starts fresh
      })),
    })),
  };
}
const SHOT_TYPE_SET = new Set<string>(SHOT_TYPES);

// ---------------------------------------------------------------- neutral people + short titles (owner rule, Dec 2026)
/**
 * VINOM is global: a writer must not give people a nationality, ethnicity or local/traditional dress the idea does
 * not state (the idea's language alone says nothing). Each group: what the writer may have added (English, in the
 * prompts) and how an idea would say it (Arabic or English) so it is allowed when the person wrote it.
 */
const CULTURE_GROUPS: { term: string; out: RegExp; idea: RegExp }[] = [
  { term: 'robe (kandura/thobe/dishdasha/jalabiya)', out: /\b(kand[ou]{1,2}ra|dishdasha|thobe?s?|thawb|jalabiy?a|galabiy?a|djellaba)\b/i, idea: /كندور|دشداش|ثوب|جلابي|جلباب|جلابية|عرّاقي|kandur|kandoor|dishdash|thob|thawb|jalab|galab|djellab/i },
  { term: 'headdress (ghutra/keffiyeh/shemagh/agal)', out: /\b(ghutra|gutra|keffiyeh|kufiya|kufiyya|shemagh|shmagh|agal|igal|egal)\b/i, idea: /غتر|شماغ|كوفي|عقال|ghutr|gutra|keffiy|kufiy|shemagh|shmagh|agal|igal/i },
  { term: 'abaya', out: /\babayas?\b/i, idea: /عباي|عباء|abaya/i },
  { term: 'veil (hijab/niqab/burqa)', out: /\b(hijab|niqab|burqa|headscarf|head scarf|chador)\b/i, idea: /حجاب|نقاب|طرح|خمار|برقع|محجب|hijab|niqab|burqa|headscarf|chador/i },
  { term: 'turban', out: /\bturbans?\b/i, idea: /عمّ?ة|عمامة|turban/i },
  { term: 'kimono/sari/hanbok', out: /\b(kimono|sari|saree|hanbok|dashiki|sombrero|lederhosen)\b/i, idea: /كيمونو|ساري|kimono|sari|saree|hanbok|dashiki|sombrero|lederhosen/i },
  { term: 'Emirati', out: /\bemirati\b/i, idea: /إمارا|امارا|دبي|أبوظبي|ابوظبي|الشارقة|emirat|dubai|abu dhabi|sharjah/i },
  { term: 'Saudi', out: /\bsaudi\b/i, idea: /سعود|الرياض|جدة|مكة|saudi|riyadh|jeddah|mecca/i },
  { term: 'Gulf / Khaleeji', out: /\b(khaleeji|gulf arab|gulf-style)\b/i, idea: /خليج|khaleej|gulf/i },
  { term: 'Arab / Middle Eastern', out: /\b(arab|arabian|arabic-looking|middle[- ]eastern)\b/i, idea: /عرب|arab|middle east|الشرق الأوسط/i },
  { term: 'a nationality', out: /\b(qatari|kuwaiti|omani|bahraini|yemeni|egyptian|sudanese|moroccan|algerian|tunisian|libyan|iraqi|syrian|lebanese|jordanian|palestinian|turkish|persian|iranian|indian|pakistani|bangladeshi|japanese|chinese|korean|nigerian|kenyan|ethiopian|mexican|brazilian)\b/i, idea: /قطر|كويت|عمان|عُمان|بحرين|يمن|مصر|سودان|مغرب|جزائر|تونس|ليبي|عراق|سوري|لبنان|أردن|اردن|فلسطين|ترك|فارس|إيران|ايران|هند|باكستان|بنغلاد|يابان|صين|كوري|نيجيري|كيني|إثيوبي|اثيوبي|مكسيك|برازيل|qatar|kuwait|oman|bahrain|yemen|egypt|sudan|morocc|alger|tunis|libya|iraq|syria|leban|jordan|palestin|turk|persia|iran|india|pakistan|bangla|japan|china|chinese|korea|niger|kenya|ethiopia|mexic|brazil/i },
];

/** What a script gives people that the idea never said: a nationality, ethnicity or traditional dress. Empty = fine. */
export function assumedCulture(idea: string, texts: string[]): string[] {
  const all = texts.join('\n');
  return CULTURE_GROUPS.filter((g) => g.out.test(all) && !g.idea.test(idea)).map((g) => g.term);
}

/** Last resort when the writer insists: the same words made neutral (never shown to the person as a nationality). */
export function neutralizeCulture(idea: string, text: string): string {
  let out = text;
  for (const g of CULTURE_GROUPS) {
    if (g.idea.test(idea)) continue;
    const re = new RegExp(g.out.source, 'gi');
    out = g.term.startsWith('robe') || g.term === 'abaya' || g.term.startsWith('kimono') ? out.replace(re, 'everyday clothes')
      : g.term.startsWith('headdress') || g.term.startsWith('veil') || g.term === 'turban' ? out.replace(re, 'no headwear')
        : out.replace(re, '');
  }
  return out.replace(/\b(a|an) (everyday clothes)/gi, '$2').replace(/ {2,}/g, ' ').replace(/ ([,.])/g, '$1').trim();
}

// words a title must not end on (a cut sentence): Arabic and English function words
const TITLE_TAIL = /^(في|على|من|إلى|الى|عن|مع|و|أو|او|ب|ل|ك|فوق|تحت|عند|لما|لـ|بين|قدام|ورا|حول|داخل|بعد|قبل|حتى|ثم|اللي|الذي|التي|in|on|at|of|to|with|and|or|the|a|an|for|from|under|over|into|by|as|while|who|that|his|her|their|its)$/i;

/** A short, complete film title from the idea: first clause, up to 5 words, never ending on a cut-off word. */
export function shortTitle(idea: string, max = 5): string {
  const clause = idea.trim().replace(/\s+/g, ' ').split(/[.،,؛;:!?؟\n—–()"«»]/)[0].trim();
  let words = clause.split(' ').filter(Boolean).slice(0, max);
  while (words.length > 1 && TITLE_TAIL.test(words[words.length - 1].replace(/[^\p{L}\p{N}]/gu, ''))) words = words.slice(0, -1);
  let t = words.join(' ');
  if (t.length > 40) t = t.slice(0, 40).replace(/\s+\S*$/, '');
  return t;
}

/** A title the writer gave, accepted only when it is short and does not end cut off. */
export function cleanTitle(t: string | null | undefined): string | null {
  const s = (t ?? '').trim().replace(/\s+/g, ' ').replace(/^["«']+|["»'.]+$/g, '');
  if (!s || s.length > 40 || s.split(' ').length > 6) return null;
  const last = s.split(' ').pop()!.replace(/[^\p{L}\p{N}]/gu, '');
  return TITLE_TAIL.test(last) ? null : s;
}
