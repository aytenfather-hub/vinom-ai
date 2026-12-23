import 'server-only';
import type { z } from 'zod';
import { createServiceClient } from '@/lib/supabase/admin';
import { quote, PricingError } from '@/config/pricing';
import { modelOpenFor } from '@/config/plan-models';
import { getPlan } from '@/config/plans';
import { getModel } from '@/lib/catalog/models';
import type { User } from '@/lib/types';
import type { Json } from '@/lib/supabase/types';
import { liveCatalog } from './gen/catalog';
import { EnhanceError, featureOn, readDirectorMessage, writeShotPrompts } from './gen/agents';
import { getBrandKit } from './brain';
import { liveOrAdmin } from './gen/characters-gate';
import {
  patchConversation, postBody, patchBody, reprice, say, startChat, startConversation, step, takeIdea, writerBrief,
  type Conversation, type ShotQuoter, type SmartTurn,
} from './agent';
import { effectivePlanId, PLAN_COLUMNS } from '@/lib/plan-grant';

/**
 * AI Director on Supabase (table agent_conversations, RLS: own rows only). The routes call these with the
 * signed-in user; every read filters by user_id here as well, so another user's id answers 404.
 * Prices come from the live table and the caller's plan, on the server, on every change.
 * Shot prompts: the scripted plan, then Claude Haiku rewrites them when agent.director is on (fallback: scripted).
 */
type Row = { id: string; user_id: string; title: string; stage: Conversation['stage']; data: Json; created_at: string; updated_at: string };
type Data = Pick<Conversation, 'idea' | 'brief' | 'messages' | 'shots' | 'totalCost'> & { writer?: 'claude' | 'script' };

const db = () => createServiceClient();
const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const MAX_CONVERSATIONS = 100;

function toConv(r: Row): Conversation & { writer?: string } {
  const d = (r.data ?? {}) as unknown as Data;
  return {
    id: r.id, userId: r.user_id, title: r.title, stage: r.stage, idea: d.idea ?? '', brief: d.brief ?? { language: 'en' },
    messages: d.messages ?? [], shots: d.shots ?? [], totalCost: d.totalCost ?? 0, createdAt: r.created_at, updatedAt: r.updated_at, writer: d.writer,
  };
}
const toData = (c: Conversation & { writer?: string }): Json =>
  ({ idea: c.idea, brief: c.brief, messages: c.messages, shots: c.shots, totalCost: c.totalCost, writer: c.writer }) as unknown as Json;

export async function getConversationReal(userId: string, id: string) {
  if (!isUuid(id)) return null;
  const { data } = await db().from('agent_conversations').select('*').eq('id', id).eq('user_id', userId).maybeSingle();
  return data ? toConv(data as Row) : null;
}

async function save(c: Conversation) {
  const { error } = await db().from('agent_conversations')
    .update({ title: c.title, stage: c.stage, data: toData(c), updated_at: new Date().toISOString() })
    .eq('id', c.id).eq('user_id', c.userId);
  if (error) throw error;
}

export async function listConversationsReal(userId: string) {
  const { data } = await db().from('agent_conversations').select('*').eq('user_id', userId).order('updated_at', { ascending: false }).limit(50);
  return (data ?? []).map((r) => {
    const c = toConv(r as Row);
    return { id: c.id, title: c.title, stage: c.stage, shotCount: c.shots.length, totalCost: c.totalCost, updatedAt: c.updatedAt };
  });
}

/** Price of each shot for this user: their plan + the live table (0 when the model cannot take the settings). */
export async function realQuoter(userId: string): Promise<{ quoter: ShotQuoter; modelOk: (slug: string) => boolean }> {
  const [live, sub] = await Promise.all([liveCatalog(), db().from('subscriptions').select(PLAN_COLUMNS).eq('user_id', userId).maybeSingle()]);
  const plan = getPlan(effectivePlanId(sub.data));
  const modelOk = (slug: string) => {
    const lm = live.models[slug];
    const m = getModel(slug);
    return !!lm?.enabled && !lm.comingSoon && m?.kind === 'video' && slug !== 'wan-animate' && modelOpenFor(plan.id, slug);
  };
  const quoter: ShotQuoter = (s) => {
    if (!modelOk(s.model)) return 0;
    try {
      return quote('video.create', { model: s.model, duration: s.duration, resolution: s.resolution ?? '720p', aspectRatio: s.aspectRatio, sound: s.sound },
        { planId: plan.id, planMaxResolution: plan.maxResolution, planBoostIncluded: plan.boostSpeed }, live.table).total;
    } catch (e) {
      if (e instanceof PricingError) return 0;
      throw e;
    }
  };
  return { quoter, modelOk };
}

/** Claude rewrites the scripted prompts; on any failure the scripted ones stay (and the reply says so). */
async function improvePrompts(c: Conversation & { writer?: string }, note?: string) {
  c.writer = 'script';
  if (!c.shots.length || !(await featureOn('agent.director').catch(() => false))) return;
  try {
    const prompts = await writeShotPrompts(c.userId, { ...writerBrief(c), note });
    c.shots.forEach((s, i) => { s.prompt = prompts[i]; });
    c.writer = 'claude';
  } catch {
    /* scripted prompts stay */
  }
}

export type RealResult = { ok: true; conversation: Conversation } | { ok: false; status: number; code: string };

export const SMART_FLAG = 'agent.smart_director';
export const smartOn = (user: User) => liveOrAdmin(SMART_FLAG, user);

/** First name for the director to use (none when the profile has no real name). */
export function firstName(displayName: string | null | undefined): string | undefined {
  const w = (displayName ?? '').trim().split(/\s+/)[0] ?? '';
  return w.length >= 2 && w.length <= 30 && !/[@\d_]/.test(w) ? w : undefined;
}

const GREET = {
  ar: { morning: 'صباح الخير', evening: 'مساء الخير', intro: 'أنا المخرج: تحكي لي الفكرة، وأكتب لك اللقطات بالتكلفة قبل أي توليد.', brand: (b: string) => `شوف هويتك «${b}» محفوظة، تحب نبدأ بواحدة من دي؟`, none: 'تحب نبدأ بواحدة من دي؟' },
  en: { morning: 'Good morning', evening: 'Good evening', intro: "I'm the Director: tell me the idea and I'll write the shots with their cost before anything is made.", brand: (b: string) => `Your «${b}» brand kit is saved. Want to start with one of these?`, none: 'Want to start with one of these?' },
};

/** «مرحبا» → the same opening as the welcome screen: time of day by the creator's clock, name, what the director does, brand kit + its ideas. */
async function greetingReply(user: User, text: string, hour: number | undefined, turn: SmartTurn): Promise<SmartTurn> {
  const lang = /[\u0600-\u06FF]/.test(text) ? 'ar' : 'en';
  const g = await directorGreeting(user, lang).catch(() => null);
  if (!g) return turn;
  const w = GREET[lang];
  const salute = hour === undefined ? '' : hour >= 4 && hour < 12 ? w.morning : w.evening;
  const hello = salute ? (g.name ? (lang === 'ar' ? `${salute} يا ${g.name} 👋` : `${salute}, ${g.name} 👋`) : `${salute} 👋`) : (g.name ? (lang === 'ar' ? `أهلاً يا ${g.name} 👋` : `Hi ${g.name} 👋`) : '👋');
  const ideas = g.ideas.length ? g.ideas : turn.suggestions;
  return { ...turn, reply: `${hello} ${w.intro} ${g.brand ? w.brand(g.brand) : w.none}`, suggestions: ideas };
}

/** Read the message with Claude (type + reply in the creator's dialect); null when it cannot (then the scripted flow answers). */
async function readTurn(user: User, c: Conversation | null, text: string, hour?: number): Promise<SmartTurn | null> {
  if (!(await smartOn(user).catch(() => false))) return null;
  const [{ data: profile }, kit] = await Promise.all([
    db().from('profiles').select('display_name').eq('user_id', user.id).maybeSingle(),
    getBrandKit(user.id).catch(() => null),
  ]);
  const history = (c?.messages ?? []).flatMap((m) => {
    const t = m.role === 'user' ? (m.text ?? m.choice?.value) : (m.say ?? m.key);
    return t ? [{ role: m.role, text: t }] : [];
  });
  try {
    const turn = await readDirectorMessage(user.id, { text, stage: c?.stage ?? 'new', name: firstName(profile?.display_name), brand: kit?.name || undefined, history });
    const greeted = (c?.messages ?? []).some((m) => m.role === 'director');
    return turn.type === 'greeting' && !greeted ? await greetingReply(user, text, hour, turn) : turn;
  } catch (e) {
    if (!(e instanceof EnhanceError)) console.warn('[director-chat]', (e as Error).message);
    return null;
  }
}

export async function converseReal(user: User, body: z.infer<typeof postBody>): Promise<RealResult> {
  const sb = db();
  let c: (Conversation & { writer?: string }) | null;
  let planned: false | { note?: string } = false;
  const text = body.text?.trim() ?? '';
  if (!body.conversationId) {
    if (!text) return { ok: false, status: 400, code: 'idea_required' };
    const turn = await readTurn(user, null, text, body.hour);
    if (!turn && text.length < 3) return { ok: false, status: 400, code: 'idea_required' };
    const { count } = await sb.from('agent_conversations').select('id', { count: 'exact', head: true }).eq('user_id', user.id);
    if ((count ?? 0) >= MAX_CONVERSATIONS) return { ok: false, status: 409, code: 'too_many_conversations' };
    const { data: row, error } = await sb.from('agent_conversations').insert({ user_id: user.id, title: text.slice(0, 60) }).select('id').single();
    if (error || !row) throw error ?? new Error('insert failed');
    if (!turn) c = startConversation(user.id, row.id, text);
    else if (turn.type === 'clear' || turn.type === 'edit') {
      c = startChat(user.id, row.id, text);
      if (takeIdea(c, text, turn)) planned = {};
    } else {
      c = startChat(user.id, row.id, text);
      say(c, turn.reply, turn.suggestions);
    }
  } else {
    c = await getConversationReal(user.id, body.conversationId);
    if (!c) return { ok: false, status: 404, code: 'not_found' };
    // free text: the smart director reads it first (a chip answer needs no reading)
    const turn = text && !body.choice ? await readTurn(user, c, text, body.hour) : null;
    if (turn && c.stage === 'chat') {
      c.messages.push({ id: crypto.randomUUID(), role: 'user', at: new Date().toISOString(), text });
      if (/^(restart|start over|reset|من جديد|ابدأ من جديد)$/i.test(text)) say(c, turn.reply, turn.suggestions);
      else if (turn.type === 'clear' || turn.type === 'edit') { if (takeIdea(c, text, turn)) planned = {}; }
      else say(c, turn.reply, turn.suggestions);
    } else if (turn && c.stage === 'plan' && turn.type !== 'clear' && turn.type !== 'edit') {
      c.messages.push({ id: crypto.randomUUID(), role: 'user', at: new Date().toISOString(), text });
      say(c, turn.reply, turn.suggestions); // a question about price, what it can do… : the plan stays as it is
    } else {
      const before = c.messages.length;
      const r = step(c, body);
      if (!r.ok) return r;
      planned = r.planned;
      // a question the scripted parser could not read: answer it in the creator's words, then ask again
      const last = c.messages.at(-1);
      if (turn && c.messages.length === before + 2 && last?.key === 'clarify') {
        if (turn.type === 'clear' || turn.type === 'edit') {
          c.messages.pop(); // a fuller idea instead of an answer: take what it says and ask only what is missing
          if (takeIdea(c, text, turn)) planned = {};
        } else {
          last.say = turn.reply;
          last.key = c.stage === 'format' ? 'askFormat' : c.stage === 'duration' ? 'askDuration' : 'askStyle';
        }
      }
    }
  }
  if (planned) await improvePrompts(c, planned.note);
  const { quoter } = await realQuoter(user.id);
  reprice(c, quoter);
  await save(c);
  return { ok: true, conversation: c };
}

export async function patchConversationReal(user: User, id: string, body: z.infer<typeof patchBody>): Promise<RealResult> {
  const c = await getConversationReal(user.id, id);
  if (!c) return { ok: false, status: 404, code: 'not_found' };
  // generation ids the caller says belong to shots: only their own video.create generations count
  const ids = Object.values(body.runs ?? {}).filter(isUuid);
  const mine = new Set<string>();
  if (ids.length) {
    const { data } = await db().from('generations').select('id').in('id', ids).eq('user_id', user.id).eq('tool', 'video.create');
    for (const g of data ?? []) mine.add(g.id);
  }
  const { quoter, modelOk } = await realQuoter(user.id);
  const res = patchConversation(user, c, body, { quoter, modelOk, runOk: (g) => mine.has(g) });
  if (!res.ok) return res;
  await save(c);
  return { ok: true, conversation: c };
}

export async function deleteConversationReal(userId: string, id: string) {
  if (!isUuid(id)) return false;
  const { data } = await db().from('agent_conversations').delete().eq('id', id).eq('user_id', userId).select('id');
  return (data ?? []).length > 0;
}

// ---------------------------------------------------------------- greeting (smart director)
const gIdeas = globalThis as unknown as { __vinomGreetIdeas?: Map<string, { at: number; ideas: string[] }> };
const ideaCache = (gIdeas.__vinomGreetIdeas ??= new Map());

export async function directorGreeting(user: User, lang: 'ar' | 'en') {
  if (!(await smartOn(user).catch(() => false))) return null;
  const [{ data: profile }, kit, { data: last }] = await Promise.all([
    db().from('profiles').select('display_name').eq('user_id', user.id).maybeSingle(),
    getBrandKit(user.id).catch(() => null),
    db().from('agent_conversations').select('id, title, stage').eq('user_id', user.id).eq('stage', 'plan').order('updated_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  const brand = kit?.name?.trim() || undefined;
  let ideas: string[] = [];
  if (brand) {
    const key = `${user.id}:${lang}:${brand}`;
    const hit = ideaCache.get(key);
    if (hit && Date.now() - hit.at < 6 * 3600_000) ideas = hit.ideas;
    else {
      const { brandVideoIdeas } = await import('./gen/agents');
      ideas = await brandVideoIdeas(user.id, { brand: [brand, kit?.tone].filter(Boolean).join(' — '), lang }).catch(() => []);
      if (ideas.length) ideaCache.set(key, { at: Date.now(), ideas });
    }
  }
  return { name: firstName(profile?.display_name), brand, last: last ? { id: last.id as string, title: (last.title as string).slice(0, 60) } : undefined, ideas };
}
