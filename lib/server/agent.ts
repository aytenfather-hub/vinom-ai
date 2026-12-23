import 'server-only';
import { z } from 'zod';
import { getDb, newId, nowIso } from './db';
import { serverQuote } from './credits';
import { PricingError } from '@/config/pricing';
import { durationsFor, getModel } from '@/lib/catalog/models';
import type { L10n, User } from '@/lib/types';

/**
 * AI Director (Phase 1 = deterministic, scripted). No LLM: the same answers always give the same plan.
 *   idea → format? → duration? → style? → shot breakdown (server-priced per shot) → edit → Run all (client posts
 *   each shot to POST /api/generations, then records the generation ids here with PATCH { runs }).
 * Phase 4 swaps `planShots()` for a real LLM call; the API contract stays the same.
 */

export type Group = 'format' | 'duration' | 'style';
export const OPTIONS = {
  format: ['vertical', 'wide', 'square'],
  duration: ['15', '30', '60'],
  style: ['cinematic', 'documentary', 'anime', 'commercial'],
} as const satisfies Record<Group, readonly string[]>;
export type Language = 'ar' | 'en' | 'none';

export interface AgentShot {
  id: string;
  n: number;
  title: L10n;
  description: L10n;
  prompt: string;
  model: string;
  duration: number;
  aspectRatio: string;
  sound: boolean;
  /** 720p when the model has it, else its next resolution (set by the server with the price) */
  resolution?: string;
  /** server quote (credits) — recomputed on every change; never accepted from the client */
  cost: number;
  generationId?: string;
}

export interface AgentMessage {
  id: string;
  role: 'user' | 'director';
  at: string;
  /** user text (free form) or a chosen option value */
  text?: string;
  choice?: { group: Group; value: string };
  /** director copy is an i18n key under agent.director.* (+ vars) so the thread is bilingual */
  key?: 'askFormat' | 'askDuration' | 'askStyle' | 'plan' | 'clarify' | 'revised' | 'running' | 'restart' | 'say';
  /** smart director: its own words in the creator's dialect (key 'say'), or a line before the asked question */
  say?: string;
  /** smart director: next messages the creator can tap (sent as their text) */
  suggestions?: string[];
  vars?: Record<string, string | number>;
  chips?: { group: Group; options: readonly string[] };
  /** render the shot breakdown card / live run card under this message */
  card?: 'plan' | 'run';
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  /** chat: the smart director is talking, no idea yet */
  stage: 'chat' | 'format' | 'duration' | 'style' | 'plan';
  idea: string;
  brief: { format?: string; duration?: number; style?: string; language: Language };
  messages: AgentMessage[];
  shots: AgentShot[];
  totalCost: number;
  createdAt: string;
  updatedAt: string;
  demo?: boolean;
}

const g = globalThis as unknown as { __vinomAgent?: Map<string, Conversation>; __vinomAgentSeeded?: Set<string> };
const store = (g.__vinomAgent ??= new Map<string, Conversation>());
const seeded = (g.__vinomAgentSeeded ??= new Set<string>());

// ------------------------------------------------------------------ script data
const RATIO: Record<string, string> = { vertical: '9:16', wide: '16:9', square: '1:1' };
/** Open on every plan (Free included): what a shot falls back to when its style's model is locked for the user. */
export const FALLBACK_SHOT_MODEL = 'seedance-1-lite';
const STYLE: Record<string, { model: string; lead: string }> = {
  cinematic: { model: 'kling-2-5-turbo', lead: 'Cinematic film look, anamorphic lens, shallow depth of field, rich moody contrast' },
  documentary: { model: 'seedance-1-lite', lead: 'Handheld documentary footage, natural light, authentic textures, observational framing' },
  anime: { model: 'hailuo-02', lead: 'Hand-drawn anime style, vibrant cel shading, expressive dynamic framing' },
  commercial: { model: 'seedance-1-lite', lead: 'Polished commercial look, clean studio lighting, crisp focus, premium feel' },
};
const BEATS: { title: L10n; description: L10n; camera: string }[] = [
  { title: { en: 'Establishing', ar: 'لقطة تأسيسية' }, description: { en: 'A wide opening shot that sets the place and mood.', ar: 'لقطة افتتاحية واسعة تعرّف بالمكان والأجواء.' }, camera: 'wide establishing shot, slow aerial push-in' },
  { title: { en: 'Introduce', ar: 'التعريف' }, description: { en: 'We meet the main subject in a medium shot.', ar: 'نتعرّف على العنصر الرئيسي في لقطة متوسطة.' }, camera: 'medium shot introducing the main subject, slow dolly forward' },
  { title: { en: 'Detail', ar: 'التفاصيل' }, description: { en: 'A close-up on the detail that makes it special.', ar: 'لقطة قريبة على التفصيلة التي تميّزه.' }, camera: 'macro close-up on a key detail, rack focus' },
  { title: { en: 'Action', ar: 'الحركة' }, description: { en: 'The moment of movement — energy and pace.', ar: 'لحظة الحركة — طاقة وإيقاع.' }, camera: 'tracking shot following the action, dynamic motion' },
  { title: { en: 'Emotion', ar: 'الإحساس' }, description: { en: 'A reaction or feeling that lands the message.', ar: 'ردّة فعل أو إحساس يوصل الرسالة.' }, camera: 'close-up on a human reaction, soft warm light' },
  { title: { en: 'Closing', ar: 'الختام' }, description: { en: 'A hero shot with room for the title or logo.', ar: 'لقطة ختامية بطولية مع مساحة للعنوان أو الشعار.' }, camera: 'hero wide shot, slow pull-back, negative space for a title' },
];
const PLAN: Record<number, { beats: number[]; each: number }> = {
  15: { beats: [0, 3, 5], each: 5 },
  30: { beats: [0, 1, 2, 3, 5], each: 6 },
  60: { beats: [0, 1, 2, 3, 4, 5], each: 10 },
};
const EXAMPLE_IDEA = 'A 15-second perfume ad set in old Jeddah at sunset';

const hasArabic = (s: string) => /[\u0600-\u06FF]/.test(s);

/** Price of one shot in credits (0 when the model cannot take these settings). Demo: the mock store's plan. */
export type ShotQuoter = (s: Pick<AgentShot, 'model' | 'duration' | 'aspectRatio' | 'sound' | 'resolution'>) => number;
const demoQuoter = (userId: string): ShotQuoter => (s) => {
  try {
    return serverQuote(userId, 'video.create', { model: s.model, duration: s.duration, resolution: s.resolution ?? '720p', aspectRatio: s.aspectRatio, sound: s.sound }).total;
  } catch (e) {
    if (e instanceof PricingError) return 0;
    throw e;
  }
};

/**
 * Fit a shot to what its model accepts: 720p when the model has it (else its next one), the nearest length it takes, a ratio it has,
 * and sound only when it makes sound. Without this a 720p / 6 s shot on a 1080p-only, 5-or-10 s model has no price.
 */
export function fitShot(s: AgentShot, wantSound: boolean) {
  const m = getModel(s.model);
  if (!m) return;
  s.resolution = ['720p', '768p', '1080p'].find((r) => m.resolutions.includes(r)) ?? m.resolutions[0] ?? '720p'; // 720p when offered: ads look poor at 480p
  const allowed = durationsFor(m, s.resolution);
  if (allowed.length && !allowed.includes(s.duration)) {
    s.duration = allowed.reduce((best, d) => (Math.abs(d - s.duration) < Math.abs(best - s.duration) ? d : best), allowed[0]);
  }
  if (m.aspectRatios?.length && !m.aspectRatios.includes(s.aspectRatio)) s.aspectRatio = m.aspectRatios[0];
  s.sound = wantSound && m.capabilities.includes('sound');
}

export function reprice(c: Conversation, quoter: ShotQuoter = demoQuoter(c.userId)) {
  // a model this plan cannot run throws (model_locked): count it as "no price" so the shot moves to the open default
  const quoteShot: ShotQuoter = (s) => { try { return quoter(s); } catch { return 0; } };
  c.shots.forEach((s, i) => {
    s.n = i + 1;
    fitShot(s, c.brief.language !== 'none');
    s.cost = quoteShot(s);
    // a model this plan cannot run (Free: config/plan-models.ts) or settings it cannot take: use the open default instead
    if (s.cost === 0 && s.model !== FALLBACK_SHOT_MODEL) {
      s.model = FALLBACK_SHOT_MODEL;
      fitShot(s, c.brief.language !== 'none');
      s.cost = quoteShot(s);
    }
  });
  c.totalCost = c.shots.reduce((a, s) => a + s.cost, 0);
}

export function planShots(c: Conversation, note?: string): AgentShot[] {
  const style = STYLE[c.brief.style ?? 'cinematic'];
  const plan = PLAN[c.brief.duration ?? 15] ?? PLAN[15];
  const ratio = RATIO[c.brief.format ?? 'wide'] ?? '16:9';
  const vo = c.brief.language === 'none' ? '' : c.brief.language === 'ar' ? ' Arabic voiceover.' : ' English voiceover.';
  return plan.beats.map((b, i) => {
    const beat = BEATS[b];
    const prompt = `${style.lead}. ${beat.camera}. ${c.idea.trim()}.${vo}${note ? ` ${note.trim()}.` : ''}`.replace(/\.\.+/g, '.');
    return { id: `${c.id}_s${i + 1}_${Math.random().toString(36).slice(2, 6)}`, n: i + 1, title: beat.title, description: beat.description, prompt: prompt.slice(0, 1200), model: style.model, duration: plan.each, aspectRatio: ratio, sound: false, cost: 0 };
  });
}

/** What a prompt writer needs about the current shot list (beat, camera move, seconds), in order. */
export function writerBrief(c: Conversation) {
  return {
    idea: c.idea,
    style: c.brief.style ?? 'cinematic',
    aspectRatio: RATIO[c.brief.format ?? 'wide'] ?? '16:9',
    language: c.brief.language,
    shots: c.shots.map((s) => ({ beat: s.title.en, camera: BEATS.find((b) => b.title.en === s.title.en)?.camera ?? '', seconds: s.duration })),
  };
}

const msg = (m: Omit<AgentMessage, 'id' | 'at'>): AgentMessage => ({ id: newId('msg'), at: nowIso(), ...m });
const ask = (group: Group, retry = false): AgentMessage =>
  msg({ role: 'director', key: retry ? 'clarify' : group === 'format' ? 'askFormat' : group === 'duration' ? 'askDuration' : 'askStyle', chips: { group, options: OPTIONS[group] } });

/** Understand a free-text answer to the current question (EN + AR keywords). */
function parseAnswer(group: Group, text: string): string | undefined {
  const s = text.toLowerCase();
  if (group === 'format') {
    if (/9:16|vertical|reels?\b|tiktok|shorts\b|stories|story\b|طولي|عمودي|ريلز|تيك/.test(s)) return 'vertical';
    if (/16:9|wide|youtube|landscape|horizontal|عرضي|يوتيوب|أفقي/.test(s)) return 'wide';
    if (/1:1|square|مربع/.test(s)) return 'square';
  }
  if (group === 'duration') {
    const n = Number(s.match(/\d+/)?.[0]);
    if (n) return n <= 20 ? '15' : n <= 45 ? '30' : '60';
    if (/minute|دقيقة/.test(s)) return '60';
  }
  if (group === 'style') {
    if (/cinem|film|سينما|سينمائي/.test(s)) return 'cinematic';
    if (/docu|real|وثائقي|واقعي/.test(s)) return 'documentary';
    if (/anime|cartoon|انمي|أنمي|كرتون/.test(s)) return 'anime';
    if (/\bads?\b|commercial|product|إعلان|تجاري|منتج/.test(s)) return 'commercial';
  }
  return undefined;
}

/** Ask the next thing the brief is missing, or build the plan once it has everything. Returns true when it planned. */
function advance(c: Conversation, lead?: string): boolean {
  const next: Group | null = !c.brief.format ? 'format' : !c.brief.duration ? 'duration' : !c.brief.style ? 'style' : null;
  if (next) {
    c.stage = next;
    c.messages.push({ ...ask(next), ...(lead ? { say: lead } : {}) });
    return false;
  }
  c.stage = 'plan';
  c.shots = planShots(c);
  c.messages.push(msg({ role: 'director', key: 'plan', vars: { count: c.shots.length, duration: c.brief.duration ?? 15 }, card: 'plan', ...(lead ? { say: lead } : {}) }));
  return true;
}

function apply(c: Conversation, group: Group, value: string): boolean {
  if (group === 'format') c.brief.format = value;
  else if (group === 'duration') c.brief.duration = Number(value);
  else c.brief.style = value;
  return advance(c);
}

// ------------------------------------------------------------------ public API
export function listConversations(user: User) {
  seedDemo(user.id);
  return [...store.values()]
    .filter((c) => c.userId === user.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((c) => ({ id: c.id, title: c.title, stage: c.stage, shotCount: c.shots.length, totalCost: c.totalCost, updatedAt: c.updatedAt, demo: c.demo }));
}

export const getConversation = (id: string) => store.get(id);

export const postBody = z.object({
  conversationId: z.string().max(64).optional(),
  text: z.string().trim().max(1000).optional(),
  choice: z.object({ group: z.enum(['format', 'duration', 'style']), value: z.string().max(20) }).optional(),
  /** the creator's local hour (0–23), so a greeting says good morning / evening by their clock */
  hour: z.number().int().min(0).max(23).optional(),
});

export type PostResult = { ok: true; conversation: Conversation } | { ok: false; status: number; code: string };

/** A new conversation from an idea (questions the idea already answers are skipped). */
export function startConversation(userId: string, id: string, idea: string): Conversation {
  const c: Conversation = {
    id, userId, title: idea.slice(0, 60), stage: 'format', idea,
    brief: { language: hasArabic(idea) ? 'ar' : 'en' }, messages: [], shots: [], totalCost: 0, createdAt: nowIso(), updatedAt: nowIso(),
  };
  c.messages.push(msg({ role: 'user', text: idea }));
  const fmt = parseAnswer('format', idea);
  const secs = idea.match(/(\d{1,3})\s*-?\s*(?:s\b|sec|second|ث|ثانية)/i)?.[1];
  if (fmt) c.brief.format = fmt;
  if (fmt && secs) { c.brief.duration = Number(parseAnswer('duration', secs)); c.stage = 'style'; c.messages.push(ask('style')); }
  else if (fmt) { c.stage = 'duration'; c.messages.push(ask('duration')); }
  else c.messages.push(ask('format'));
  return c;
}

/**
 * One turn on an existing conversation (choice chip or free text), mutating `c`. Returns `planned` with the
 * revision note when the shot list was (re)built, so the caller can let a writer improve the prompts and re-price.
 */
export function step(c: Conversation, body: z.infer<typeof postBody>): { ok: true; planned: false | { note?: string } } | { ok: false; status: number; code: string } {
  c.updatedAt = nowIso();
  if (body.choice) {
    const { group, value } = body.choice;
    if (c.stage !== group || !(OPTIONS[group] as readonly string[]).includes(value)) return { ok: false, status: 409, code: 'unexpected_choice' };
    c.messages.push(msg({ role: 'user', choice: { group, value } }));
    return { ok: true, planned: apply(c, group, value) ? {} : false };
  }
  const text = body.text?.trim();
  if (!text) return { ok: false, status: 400, code: 'text_required' };
  c.messages.push(msg({ role: 'user', text }));
  if (/^(restart|start over|reset|من جديد|ابدأ من جديد)$/i.test(text)) {
    c.brief = { language: c.brief.language };
    c.stage = 'format';
    c.shots = [];
    c.totalCost = 0;
    c.messages.push(msg({ role: 'director', key: 'restart' }), ask('format'));
    return { ok: true, planned: false };
  }
  if (c.stage === 'plan') {
    const keep = new Map<number, AgentShot>(c.shots.map((s) => [s.n, s]));
    c.shots = planShots(c, text).map((s) => ({ ...s, model: keep.get(s.n)?.model ?? s.model, duration: keep.get(s.n)?.duration ?? s.duration }));
    c.messages.push(msg({ role: 'director', key: 'revised', vars: { count: c.shots.length }, card: 'plan' }));
    return { ok: true, planned: { note: text } };
  }
  if (c.stage === 'chat') { c.messages.push(msg({ role: 'director', key: 'clarify' })); return { ok: true, planned: false }; }
  const value = parseAnswer(c.stage, text);
  if (value) return { ok: true, planned: apply(c, c.stage, value) ? {} : false };
  c.messages.push(ask(c.stage, true));
  return { ok: true, planned: false };
}

// ------------------------------------------------------------------ smart director (real data, flag agent.smart_director)
export interface SmartTurn {
  type: 'greeting' | 'capabilities' | 'price' | 'vague' | 'clear' | 'edit' | 'offtopic';
  reply: string; suggestions: string[]; idea: string;
  format: 'vertical' | 'wide' | 'square' | 'unknown'; seconds: number; style: 'cinematic' | 'documentary' | 'anime' | 'commercial' | 'unknown';
}

/** A conversation that starts with talk, not an idea yet («مرحبا», «شنو تقدر تعمل؟», «بكم؟», «عايز فيديو»). */
export function startChat(userId: string, id: string, text: string): Conversation {
  return { id, userId, title: text.slice(0, 60), stage: 'chat', idea: '', brief: { language: hasArabic(text) ? 'ar' : 'en' }, messages: [msg({ role: 'user', text })], shots: [], totalCost: 0, createdAt: nowIso(), updatedAt: nowIso() };
}

/** The director's own words (no question asked), with tap-to-send suggestions. */
export function say(c: Conversation, reply: string, suggestions: string[]) {
  c.messages.push(msg({ role: 'director', key: 'say', say: reply, suggestions: suggestions.length ? suggestions : undefined }));
  c.updatedAt = nowIso();
}

/**
 * A clear idea: take what the message already says (size, length, style), default the rest an ad needs
 * (15 s, commercial look) and ask only what is still missing (normally the size); then the priced plan.
 * Returns true when the plan was built.
 */
export function takeIdea(c: Conversation, text: string, turn: SmartTurn): boolean {
  const idea = (turn.idea || text).trim();
  if (c.stage === 'chat' || !c.idea) { c.idea = idea; c.title = idea.slice(0, 60); }
  c.brief.language = hasArabic(text) ? 'ar' : c.brief.language === 'none' ? 'none' : 'en';
  const fmt = turn.format !== 'unknown' ? turn.format : parseAnswer('format', text);
  if (fmt) c.brief.format = fmt;
  const secs = turn.seconds > 0 ? turn.seconds : Number(text.match(/(\d{1,3})\s*-?\s*(?:s\b|sec|second|ث|ثانية)/i)?.[1] ?? 0);
  c.brief.duration = secs ? Number(parseAnswer('duration', String(secs))) : c.brief.duration ?? 15;
  c.brief.style = turn.style !== 'unknown' ? turn.style : parseAnswer('style', text) ?? c.brief.style ?? 'commercial';
  c.updatedAt = nowIso();
  return advance(c, turn.reply);
}

/** Demo-mode wrapper (in-memory store, mock prices). Real data: lib/server/agent-real.ts. */
export function converse(user: User, body: z.infer<typeof postBody>): PostResult {
  if (!body.conversationId) {
    const idea = body.text?.trim();
    if (!idea || idea.length < 3) return { ok: false, status: 400, code: 'idea_required' };
    const c = startConversation(user.id, newId('agc'), idea);
    store.set(c.id, c);
    return { ok: true, conversation: c };
  }
  const c = store.get(body.conversationId);
  if (!c || c.userId !== user.id) return { ok: false, status: 404, code: 'not_found' };
  const r = step(c, body);
  if (!r.ok) return r;
  reprice(c);
  return { ok: true, conversation: c };
}

export const patchBody = z.object({
  language: z.enum(['ar', 'en', 'none']).optional(),
  shots: z.array(z.object({ id: z.string().max(80), prompt: z.string().trim().min(3).max(1200), model: z.string().max(40), duration: z.number().int().min(3).max(15) })).max(12).optional(),
  runs: z.record(z.string().max(80), z.string().max(64)).optional(),
});

/** Edits the plan. `runOk` says whether a generation id is the caller's own video.create (demo: the mock store). */
export function patchConversation(
  user: User, c: Conversation, body: z.infer<typeof patchBody>,
  opts: { quoter?: ShotQuoter; runOk?: (genId: string) => boolean; modelOk?: (slug: string) => boolean } = {},
): { ok: true } | { ok: false; status: number; code: string } {
  if (c.stage !== 'plan') return { ok: false, status: 409, code: 'no_plan' };
  if (body.language) c.brief.language = body.language;
  if (body.shots) {
    const byId = new Map(c.shots.map((s) => [s.id, s]));
    const next: AgentShot[] = [];
    for (const e of body.shots) {
      const s = byId.get(e.id);
      if (!s) return { ok: false, status: 400, code: 'unknown_shot' };
      const m = getModel(e.model);
      if (!m || m.kind !== 'video' || m.comingSoon || e.model === 'wan-animate' || (opts.modelOk && !opts.modelOk(e.model))) return { ok: false, status: 400, code: 'invalid_model' };
      const changed = s.prompt !== e.prompt || s.model !== e.model || s.duration !== e.duration;
      next.push({ ...s, prompt: e.prompt, model: e.model, duration: e.duration, generationId: changed ? undefined : s.generationId });
    }
    c.shots = next;
  }
  if (body.runs) {
    const db = getDb();
    const runOk = opts.runOk ?? ((genId: string) => { const gen = db.generations.get(genId); return !!gen && gen.userId === user.id && gen.tool === 'video.create'; });
    let added = 0;
    for (const [shotId, genId] of Object.entries(body.runs)) {
      const s = c.shots.find((x) => x.id === shotId);
      if (!s || !runOk(genId)) return { ok: false, status: 400, code: 'invalid_run' };
      if (s.generationId !== genId) added++;
      s.generationId = genId;
    }
    const last = c.messages.at(-1);
    if (added && !(last?.card === 'run')) c.messages.push(msg({ role: 'director', key: 'running', vars: { count: c.shots.length }, card: 'run' }));
  }
  reprice(c, opts.quoter);
  c.updatedAt = nowIso();
  return { ok: true };
}

export function deleteConversation(id: string) {
  store.delete(id);
}

/** One finished demo conversation per user so the history list isn't empty. */
function seedDemo(userId: string) {
  if (seeded.has(userId)) return;
  seeded.add(userId);
  const c: Conversation = {
    id: `agc_demo_${userId}`, userId, title: EXAMPLE_IDEA, stage: 'format', idea: EXAMPLE_IDEA, brief: { language: 'en' },
    messages: [], shots: [], totalCost: 0, createdAt: new Date(Date.now() - 86_400_000).toISOString(), updatedAt: new Date(Date.now() - 86_400_000).toISOString(), demo: true,
  };
  c.messages.push(msg({ role: 'user', text: EXAMPLE_IDEA }), ask('format'));
  c.messages.push(msg({ role: 'user', choice: { group: 'format', value: 'vertical' } }));
  apply(c, 'format', 'vertical');
  c.messages.push(msg({ role: 'user', choice: { group: 'duration', value: '15' } }));
  apply(c, 'duration', '15');
  c.messages.push(msg({ role: 'user', choice: { group: 'style', value: 'commercial' } }));
  apply(c, 'style', 'commercial');
  reprice(c);
  for (const m of c.messages) m.at = c.createdAt;
  store.set(c.id, c);
}
