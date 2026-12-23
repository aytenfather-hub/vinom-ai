import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { serverSecret } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import { models, type ModelDef } from '@/lib/catalog/models';
import { quote, type PriceTable } from '@/config/pricing';
import { CLAUDE_MODEL, claudeUsd } from './agents';
import { liveCatalog } from './catalog';
import { modelOpenFor } from '@/config/plan-models';
import { PLAN_COLUMNS, effectivePlanId } from '@/lib/plan-grant';

/**
 * «تلقائي ✨» — picks the model for a request and says why, with the price. Flag `studio.auto_pick` (off by default).
 * Claude Haiku 5.5 chooses only among models that are ON and can do what the request needs (image in, end frame,
 * sound); the price shown is computed here from the live price table, never by the model. If Claude is off,
 * over budget or unsure, a plain rule picks instead (cheapest capable model) — the answer says which one decided.
 */
export interface AutoNeed {
  kind: 'image' | 'video';
  prompt: string;
  hasImage: boolean;
  hasEnd: boolean;
  sound: boolean;
  locale: 'ar' | 'en';
}
export interface Candidate { slug: string; name: string; maker: string; credits: number; caps: string[]; tags: string[]; resolutions: string[]; note: string }
export interface AutoPick { model: string; reason: string; credits: number; by: 'claude' | 'rule'; alternatives: { model: string; credits: number }[] }

const DEFAULTS = { image: { resolution: '1K', numImages: 1 }, video: { duration: 5, resolution: '720p' } } as const;

/** Quote for a typical request on this model (lowest resolution it offers at our default length). */
function typicalCredits(m: ModelDef, table: PriceTable, need: AutoNeed): number | null {
  try {
    if (m.kind === 'image') {
      const res = m.resolutions.includes('1K') ? '1K' : m.resolutions[0] ?? '1K';
      return quote('image.create', { model: m.slug, resolution: res, numImages: 1 }, { planId: 'pro', planMaxResolution: '4K', planBoostIncluded: true }, table).total;
    }
    const durs = m.durations?.length ? m.durations : [5];
    const duration = durs.reduce((a, b) => (Math.abs(b - 5) < Math.abs(a - 5) ? b : a), durs[0]);
    const res = m.resolutions.includes('720p') ? '720p' : m.resolutions[0];
    return quote('video.create', { model: m.slug, duration, resolution: res, sound: need.sound && m.capabilities.includes('sound') }, { planId: 'pro', planMaxResolution: '4K', planBoostIncluded: true }, table).total;
  } catch {
    return null;
  }
}

export function candidatesFor(need: AutoNeed, enabled: (slug: string) => boolean, table: PriceTable): Candidate[] {
  const out: Candidate[] = [];
  for (const m of models) {
    if (m.kind !== need.kind || m.utility || m.comingSoon || !enabled(m.slug)) continue;
    const caps = m.capabilities;
    if (need.kind === 'image' && need.hasImage && !caps.includes('image-to-image')) continue;
    if (need.kind === 'video' && need.hasImage && !caps.includes('image-to-video')) continue;
    if (need.kind === 'video' && !need.hasImage && !caps.includes('text-to-video')) continue;
    if (need.hasEnd && !caps.includes('start-end-frame')) continue;
    if (need.sound && !caps.includes('sound')) continue;
    const credits = typicalCredits(m, table, need);
    if (credits === null) continue;
    out.push({ slug: m.slug, name: m.name, maker: m.maker, credits, caps, tags: m.tags, resolutions: m.resolutions, note: m.long.en });
  }
  return out.sort((a, b) => a.credits - b.credits);
}

/** The rule when Claude does not decide: text in images → Ideogram/GPT Image; otherwise the cheapest capable model. */
export function rulePick(need: AutoNeed, cands: Candidate[]): Candidate | null {
  if (!cands.length) return null;
  if (need.kind === 'image' && /["«»“”]|text|poster|logo|menu|بوستر|شعار|مكتوب|كتابة|منيو|قائمة/i.test(need.prompt)) {
    const typo = cands.find((c) => c.slug === 'ideogram-4-6') ?? cands.find((c) => c.slug === 'gpt-image-2-6');
    if (typo) return typo;
  }
  return cands[0];
}

const Pick = z.object({ model: z.string(), reason: z.string() });

const SYSTEM = `You choose the best AI model for one request in a creative studio. You get the request and a list of candidate
models that can all do it, each with its price in credits for a typical run. Pick the one that best fits the request's
content (people and motion, products, text inside the image, cinematic camera, sound and speech, speed) and give good value:
do not pick an expensive model when a cheaper one does the job just as well. Reply with the model slug from the list and one
short sentence (max 25 words) explaining why, in the user's language (Arabic or English as given). Never mention prices.`;

let client: Anthropic | null = null;
const claude = () => (client ??= new Anthropic({ apiKey: serverSecret('ANTHROPIC_API_KEY', 'anthropic'), maxRetries: 1, timeout: 15_000 }));

export async function autoPick(userId: string, need: AutoNeed): Promise<AutoPick | null> {
  const [live, sub] = await Promise.all([
    liveCatalog(),
    createServiceClient().from('subscriptions').select(PLAN_COLUMNS).eq('user_id', userId).maybeSingle(),
  ]);
  const planId = effectivePlanId(sub.data);
  // only models this user's plan can run (Free: config/plan-models.ts)
  const cands = candidatesFor(need, (s) => live.models[s]?.enabled === true && !live.models[s]?.comingSoon && modelOpenFor(planId, s), live.table);
  const fallback = rulePick(need, cands);
  if (!fallback) return null;
  const alternatives = (picked: string) => cands.filter((c) => c.slug !== picked).slice(0, 3).map((c) => ({ model: c.slug, credits: c.credits }));
  const ruleAnswer = (): AutoPick => ({
    model: fallback.slug,
    credits: fallback.credits,
    by: 'rule',
    reason: need.locale === 'ar' ? `أرخص موديل يقدر يعمل طلبك (${fallback.name}).` : `The lowest-cost model that can do this request (${fallback.name}).`,
    alternatives: alternatives(fallback.slug),
  });
  if (cands.length === 1) return ruleAnswer();

  const sb = createServiceClient();
  const EST = 0.002;
  const { data: okSpend } = await sb.rpc('reserve_spend', { p_provider: 'anthropic', p_usd: EST });
  if (okSpend !== true) return ruleAnswer();
  let usd = 0;
  let usage = { input_tokens: 0, output_tokens: 0 };
  let ok = false;
  try {
    const list = cands.map((c) => `- ${c.slug} | ${c.name} by ${c.maker} | ${c.credits} credits | ${c.resolutions.join('/')} | tags: ${c.tags.join(',') || '-'} | ${c.note}`).join('\n');
    const res = await claude().messages.parse({
      model: CLAUDE_MODEL,
      max_tokens: 300,
      thinking: { type: 'disabled' },
      output_config: { effort: 'low', format: zodOutputFormat(Pick) },
      system: SYSTEM,
      messages: [{
        role: 'user',
        content: `Language: ${need.locale === 'ar' ? 'Arabic' : 'English'}\nKind: ${need.kind}${need.hasImage ? ', starts from the user image' : ''}${need.hasEnd ? ', with an end frame' : ''}${need.sound ? ', with sound' : ''}\n<request>\n${need.prompt.slice(0, 1200)}\n</request>\nCandidates:\n${list}`,
      }],
    });
    usage = res.usage;
    usd = claudeUsd(usage);
    const picked = res.stop_reason === 'refusal' ? undefined : cands.find((c) => c.slug === res.parsed_output?.model);
    if (!picked || !res.parsed_output?.reason) return ruleAnswer();
    ok = true;
    return { model: picked.slug, credits: picked.credits, by: 'claude', reason: res.parsed_output.reason.trim().slice(0, 240), alternatives: alternatives(picked.slug) };
  } catch (e) {
    console.warn('[auto-pick] claude failed:', e instanceof Error ? e.message.slice(0, 160) : e);
    return ruleAnswer();
  } finally {
    await sb.rpc('adjust_spend', { p_provider: 'anthropic', p_delta: usd - EST });
    await sb.from('ai_usage').insert({ user_id: userId, feature: 'auto_pick', model: CLAUDE_MODEL, input_tokens: usage.input_tokens, output_tokens: usage.output_tokens, usd, ok, ref: null });
  }
}
