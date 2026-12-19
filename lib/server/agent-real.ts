import 'server-only';
import type { z } from 'zod';
import { createServiceClient } from '@/lib/supabase/admin';
import { quote, PricingError } from '@/config/pricing';
import { getPlan } from '@/config/plans';
import { getModel } from '@/lib/catalog/models';
import type { User } from '@/lib/types';
import type { Json } from '@/lib/supabase/types';
import { liveCatalog } from './gen/catalog';
import { featureOn, writeShotPrompts } from './gen/agents';
import {
  patchConversation, postBody, patchBody, reprice, startConversation, step, writerBrief,
  type Conversation, type ShotQuoter,
} from './agent';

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
  const [live, sub] = await Promise.all([liveCatalog(), db().from('subscriptions').select('plan_id').eq('user_id', userId).maybeSingle()]);
  const plan = getPlan((sub.data?.plan_id ?? 'free') as Parameters<typeof getPlan>[0]);
  const modelOk = (slug: string) => {
    const lm = live.models[slug];
    const m = getModel(slug);
    return !!lm?.enabled && !lm.comingSoon && m?.kind === 'video' && slug !== 'wan-animate';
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

export async function converseReal(user: User, body: z.infer<typeof postBody>): Promise<RealResult> {
  const sb = db();
  let c: (Conversation & { writer?: string }) | null;
  if (!body.conversationId) {
    const idea = body.text?.trim();
    if (!idea || idea.length < 3) return { ok: false, status: 400, code: 'idea_required' };
    const { count } = await sb.from('agent_conversations').select('id', { count: 'exact', head: true }).eq('user_id', user.id);
    if ((count ?? 0) >= MAX_CONVERSATIONS) return { ok: false, status: 409, code: 'too_many_conversations' };
    const { data: row, error } = await sb.from('agent_conversations').insert({ user_id: user.id, title: idea.slice(0, 60) }).select('id').single();
    if (error || !row) throw error ?? new Error('insert failed');
    c = startConversation(user.id, row.id, idea);
  } else {
    c = await getConversationReal(user.id, body.conversationId);
    if (!c) return { ok: false, status: 404, code: 'not_found' };
    const r = step(c, body);
    if (!r.ok) return r;
    if (r.planned) await improvePrompts(c, r.planned.note);
  }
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
