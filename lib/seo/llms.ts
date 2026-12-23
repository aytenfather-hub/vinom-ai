import 'server-only';
import { integrations, isRealData } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';
import { liveCatalog, type LiveCatalog } from '@/lib/server/gen/catalog';
import { liveHidden, liveSoon } from '@/lib/server/model-pages';
import { createServiceClient } from '@/lib/supabase/admin';
import { models, type ModelDef } from '@/lib/catalog/models';
import { typicalVideoRun } from '@/lib/catalog/price-examples';
import { tools } from '@/lib/catalog/tools';
import { helpArticles } from '@/lib/content/help';
import { plans, topUpPacks } from '@/config/plans';
import { defaultPriceTable, quote, type PriceTable } from '@/config/pricing';
import { EDIT_FROM_SECONDS, editToolFrom } from '@/config/price-table';
import { COMPANY, LEGAL_PATHS } from '@/config/company';
import { LEGAL_TEXTS } from '@/lib/content/legal-texts.generated';
/** same order as the tools directory (components/marketing/tools-directory TOOL_CATEGORIES) */
const TOOL_CATEGORIES = ['video', 'image', 'audio', 'edit'] as const;

/**
 * /llms.txt and /pricing.md: VINOM described for AI assistants and agents (flag `seo.llms_txt`).
 * Everything is read from the same sources the site uses: the model catalog, the plans and packs, and the live price
 * table (`pricing_rules`, the one the server charges with). Nothing here is typed by hand twice.
 */
export const LLMS_FLAG = 'seo.llms_txt';

/**
 * On: the flag in the database (vinomai.com). With no database configured at all (local demo, the staging preview)
 * there is no switch to read, so the files are on there and can be checked. A database that fails to answer = off.
 */
export async function llmsOn(): Promise<boolean> {
  if (!isRealData() || !integrations().supabase) return true;
  try {
    return await featureOn(LLMS_FLAG);
  } catch {
    return false;
  }
}

type Prices = { table: PriceTable; live: LiveCatalog | null; updatedAt: string };

/** The live price table and the last time any price changed (or the build, whichever is later). */
async function prices(): Promise<Prices> {
  const built = process.env.VINOM_BUILT_AT ?? null;
  if (!isRealData()) return { table: defaultPriceTable, live: null, updatedAt: built ?? new Date().toISOString() };
  try {
    const live = await liveCatalog();
    const { data } = await createServiceClient().from('pricing_rules').select('updated_at').order('updated_at', { ascending: false }).limit(1);
    const last = (data?.[0]?.updated_at as string | undefined) ?? null;
    const updatedAt = [last, built].filter((x): x is string => !!x).sort().pop() ?? new Date().toISOString();
    return { table: live.table, live, updatedAt };
  } catch {
    return { table: defaultPriceTable, live: null, updatedAt: built ?? new Date().toISOString() };
  }
}

/** Models a customer can use right now (live switch when there is a database, else the code defaults). */
function openModels(live: LiveCatalog | null): ModelDef[] {
  return models
    .filter((m) => !m.utility && (live ? !liveSoon(live, m) && !liveHidden(live, m) : m.enabled && !m.comingSoon))
    .sort((a, b) => a.order - b.order);
}

const UNIT: Record<string, [string, string]> = {
  image: ['image', 'صورة'],
  second: ['second of video', 'ثانية فيديو'],
  '100chars': ['100 characters', '100 حرف'],
  '10seconds': ['10 seconds', '10 ثوانٍ'],
  clip: ['clip', 'مقطع'],
  minute: ['minute', 'دقيقة'],
  job: ['job', 'عملية'],
};
const KIND: Record<string, string> = { image: 'Image', video: 'Video', audio: 'Audio', '3d': '3D' };
const day = (iso: string) => iso.slice(0, 10);
/** a price as stored (the database keeps 6.000) shown as 6 */
const cr = (n: number | string) => String(Number(n));
const usd = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** One typical run, priced by quote() exactly as the server would charge it (same as the pricing page). */
function typical(m: ModelDef, table: PriceTable): string | null {
  const ctx = { planId: 'ultimate', planMaxResolution: '4K', planBoostIncluded: true } as const;
  try {
    if (m.kind === 'image') {
      const res = m.resolutions.includes('1K') ? '1K' : m.resolutions[0];
      return `${quote('image.create', { model: m.slug, resolution: res, numImages: 1 }, ctx, table).total} ✦ (1 image${res ? `, ${res}` : ''})`;
    }
    if (m.kind !== 'video' || m.slug === 'wan-animate') return null;
    const run = typicalVideoRun(m, table);
    const total = quote('video.create', { model: m.slug, duration: run.duration, resolution: run.resolution, sound: run.sound }, ctx, table).total;
    return `${total} ✦ (${run.duration}s, ${run.resolution}${run.soundMatters ? ', without sound' : ''})`;
  } catch {
    return null;
  }
}

/** "6 ✦ per second of video (480p 3 ✦, 720p 6 ✦, 1080p 11 ✦)" */
function unitPrice(m: ModelDef, table: PriceTable): string | null {
  const p = table.modelBase[m.slug];
  if (!p) return null;
  const unit = p.unit === 'second' && m.kind !== 'video' ? 'second' : (UNIT[p.unit]?.[0] ?? p.unit);
  // "720p:silent" = the same resolution without sound (Veo); everything else is the resolution itself
  const label = (r: string) => (r.endsWith(':silent') ? `${r.slice(0, -7)} without sound` : r);
  const silent = p.res ? Object.keys(p.res).some((r) => r.endsWith(':silent')) : false;
  const res = p.res && Object.keys(p.res).length > 1
    ? ` (${Object.entries(p.res).map(([r, v]) => `${label(r)}${silent && !r.endsWith(':silent') ? ' with sound' : ''}: ${cr(v.perUnit)} ✦`).join(', ')})`
    : '';
  return `${cr(p.perUnit)} ✦ per ${unit}${res}`;
}

/** The plain "In short" paragraph of the Refund Policy, from the published legal text itself. */
function refundSummary(locale: 'en' | 'ar') {
  const md = LEGAL_TEXTS[locale].refunds;
  const m = /^>\s*\*\*[^*]+\*\*\s*([\s\S]*?)\n\n/m.exec(md);
  return (m?.[1] ?? '').replace(/\n>\s*/g, ' ').trim();
}

// ------------------------------------------------------------------------------------------------ /pricing.md
export async function pricingMarkdown(origin: string): Promise<string> {
  const { table, live, updatedAt } = await prices();
  const L: string[] = [];
  L.push('# VINOM AI pricing', '');
  L.push(`> Prices for ${origin}. Generated from the live price table the server charges with. Last updated: ${day(updatedAt)}.`, '');
  L.push('All prices are in US dollars and include applicable taxes. Checkout is run by Stripe, and purchases are sold by Link (a Stripe company) as merchant of record. Generations are paid with credits (✦). The cost of every generation is shown before you press Generate, and you are only charged when it succeeds.', '');

  L.push('## Plans', '');
  L.push('| Plan | Monthly | Yearly (per month) | Credits per month | Daily free credits | Parallel jobs | Max resolution | Watermark | Commercial use |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  for (const p of plans) {
    L.push(`| ${p.name.en} | ${usd(p.priceMonthly)} | ${usd(p.priceYearly)} | ${p.monthlyCredits} | ${p.dailyFreeCredits ?? 0} | ${p.concurrency} | ${p.maxResolution} | ${p.watermark ? 'yes' : 'no'} | ${p.commercialUse ? 'yes' : 'no'} |`);
  }
  L.push('', 'Plans renew automatically until cancelled; cancelling stops the next renewal only. Yearly plans are billed once a year.', '');

  L.push('## Credit packs (one-off, no subscription)', '');
  L.push('| Pack | Price | Credits | Bonus credits | Price per 100 credits |', '|---|---|---|---|---|');
  for (const k of topUpPacks) L.push(`| ${k.credits} ✦ | ${usd(k.priceUsd)} | ${k.credits} | ${k.bonus} | ${usd((k.priceUsd / (k.credits + k.bonus)) * 100)} |`);
  L.push('');

  const open = openModels(live);
  for (const kind of ['image', 'video', 'audio'] as const) {
    const rows = open.filter((m) => m.kind === kind);
    if (!rows.length) continue;
    L.push(`## ${KIND[kind]} models`, '');
    const withRun = kind !== 'audio';
    L.push(withRun ? '| Model | Maker | Price | Typical run |' : '| Model | Maker | Price |', withRun ? '|---|---|---|---|' : '|---|---|---|');
    for (const m of rows) {
      const u = unitPrice(m, table);
      if (!u) continue;
      const link = `[${m.name}](${origin}/en/models/${m.slug})`;
      L.push(withRun ? `| ${link} | ${m.maker} | ${u} | ${typical(m, table) ?? 'depends on the length of your clip'} |` : `| ${link} | ${m.maker} | ${u} |`);
    }
    L.push('');
  }

  // the same "from" price the /tools cards show (editToolFrom), and the unit price it comes from
  const editRows = tools.filter((x) => x.category === 'edit');
  if (editRows.length) {
    L.push('## Editing tools', '', `| Tool | Price | From (one image, or a ${EDIT_FROM_SECONDS}-second clip at 1080p) |`, '|---|---|---|');
    for (const x of editRows) {
      const from = editToolFrom(x.slug, table);
      let price: string | null = null;
      if (x.slug === 'upscale-video') {
        const m = table.modelBase['topaz-video-upscale'];
        price = m?.res ? `${Object.entries(m.res).map(([r, v]) => `${cr(v.perUnit)} ✦ per second at ${r}`).join(', ')}` : m ? `${cr(m.perUnit)} ✦ per second` : null;
      } else {
        const v = table.toolBase[`edit.${x.slug}`];
        if (v) price = `${cr(v.perUnit)} ✦ per ${v.unit === 'second' ? 'second' : UNIT[v.unit]?.[0] ?? v.unit}${x.slug === 'upscale-image' ? ' (2×; 4× costs double)' : ''}`;
      }
      if (price == null || from == null) continue;
      L.push(`| ${x.name.en} | ${price} | ${from} ✦ |`);
    }
    L.push('');
  }

  L.push('## Refunds', '', refundSummary('en'), '', `Full policy: ${origin}/en${LEGAL_PATHS.refunds}`, '');
  L.push('## More', '');
  L.push(`- Pricing page: ${origin}/en/pricing`, `- All models: ${origin}/en/models`, `- Terms of Service: ${origin}/en${LEGAL_PATHS.terms}`, `- Contact: ${COMPANY.email.support}`, '');
  L.push(`${COMPANY.legalName}, trading as VINOM AI · Company No. ${COMPANY.number} · Registered in England and Wales`, '');
  return L.join('\n');
}

// ------------------------------------------------------------------------------------------------ /llms.txt
const CATEGORY: Record<string, [string, string]> = {
  video: ['Video tools', 'أدوات الفيديو'],
  image: ['Image tools', 'أدوات الصور'],
  audio: ['Audio and voice tools', 'أدوات الصوت'],
  edit: ['Editing tools', 'أدوات التعديل'],
};

export async function llmsText(origin: string): Promise<string> {
  const { live } = await prices();
  const open = openModels(live).filter((m) => m.kind === 'image' || m.kind === 'video' || m.kind === 'audio');
  const en = (p: string) => `${origin}/en${p}`;
  const ar = (p: string) => `${origin}/ar${p}`;
  const L: string[] = [];

  L.push('# VINOM AI', '');
  L.push('> VINOM AI is an AI creative studio in Arabic and English. People make images, videos, voice-overs, songs, product ads and short films with leading AI models (FLUX, Seedream, Nano Banana, Kling, Seedance, Veo, ElevenLabs and more) in one place, with one credit balance. Prices are shown before every generation.', '');
  L.push(`VINOM AI is operated by ${COMPANY.legalName} (Company No. ${COMPANY.number}, England and Wales). Every page exists in English (/en) and Arabic (/ar). Free accounts get 10 credits a day; paid plans start at $9 a month.`, '');

  L.push('## Start here', '');
  L.push(`- [Pricing](${en('/pricing')}): plans, credit packs and the price of a typical run on every model`);
  L.push(`- [Pricing in Markdown](${origin}/pricing.md): the same prices as plain text for agents, generated from the live price table`);
  L.push(`- [All models](${en('/models')}): every image, video and audio model on VINOM with what it is best at`);
  L.push(`- [All tools](${en('/tools')}): ready-made tools for video, image, audio and editing`);
  L.push(`- [Explore](${en('/explore')}): work published by the community`);
  L.push(`- [Sign up](${en('/signup')}): create a free account`, '');

  for (const kind of ['image', 'video', 'audio'] as const) {
    L.push(`## ${KIND[kind]} models`, '');
    for (const m of open.filter((x) => x.kind === kind)) L.push(`- [${m.name}](${en(`/models/${m.slug}`)}): by ${m.maker}. ${m.description.en}`);
    L.push('');
  }

  L.push('## Tools', '');
  for (const c of TOOL_CATEGORIES) {
    L.push(`- [${CATEGORY[c][0]}](${en(`/tools/${c}`)}): ${tools.filter((x) => x.category === c).map((x) => x.name.en).join(', ')}`);
  }
  L.push('');

  L.push('## Help', '');
  L.push(`- [Help centre](${en('/help')}): guides and answers`);
  for (const a of helpArticles.filter((x) => x.popular)) L.push(`- [${a.title.en}](${en(`/help/${a.slug}`)}): ${a.excerpt.en}`);
  L.push(`- [Contact](${en('/contact')}): ${COMPANY.email.support}`, '');

  L.push('## Legal', '');
  L.push(`- [Terms of Service](${en(LEGAL_PATHS.terms)}): the agreement for using VINOM AI`);
  L.push(`- [Refund Policy](${en(LEGAL_PATHS.refunds)}): full refund within 14 days if no credits were used`);
  L.push(`- [Privacy Policy](${en(LEGAL_PATHS.privacy)}): what data we collect and why`);
  L.push(`- [Acceptable Use Policy](${en(LEGAL_PATHS.acceptableUse)}): what may not be created`);
  L.push(`- [Cookie Policy](${en(LEGAL_PATHS.cookies)}): cookies and how to control them`, '');

  L.push('## بالعربية', '');
  L.push('> ڤينوم (VINOM AI) استوديو إبداعي بالذكاء الاصطناعي بالعربية والإنجليزية: صور وفيديو وتعليق صوتي وأغانٍ وإعلانات منتجات وأفلام قصيرة بأقوى الموديلات في مكان واحد وبرصيد واحد. السعر يظهر قبل كل توليد، والحساب المجاني فيه 10 رصيد كل يوم.', '');
  L.push(`- [الأسعار](${ar('/pricing')}): الباقات وباقات الرصيد وسعر كل موديل`);
  L.push(`- [كل الموديلات](${ar('/models')}): موديلات الصور والفيديو والصوت`);
  L.push(`- [كل الأدوات](${ar('/tools')}): أدوات جاهزة للفيديو والصور والصوت والتعديل`);
  for (const c of TOOL_CATEGORIES) L.push(`- [${CATEGORY[c][1]}](${ar(`/tools/${c}`)})`);
  L.push(`- [استكشف](${ar('/explore')}): أعمال المجتمع`);
  L.push(`- [مركز المساعدة](${ar('/help')}): شروحات وإجابات`);
  L.push(`- [شروط الخدمة](${ar(LEGAL_PATHS.terms)})`);
  L.push(`- [سياسة الاسترداد](${ar(LEGAL_PATHS.refunds)}): ${refundSummary('ar')}`);
  L.push(`- [سياسة الخصوصية](${ar(LEGAL_PATHS.privacy)})`);
  L.push(`- [سياسة الاستخدام المقبول](${ar(LEGAL_PATHS.acceptableUse)})`, '');
  return L.join('\n');
}
