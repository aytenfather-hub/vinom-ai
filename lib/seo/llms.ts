import 'server-only';
import { integrations, isRealData } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';
import { liveCatalog, type LiveCatalog } from '@/lib/server/gen/catalog';
import { liveHidden, liveSoon } from '@/lib/server/model-pages';
import { createServiceClient } from '@/lib/supabase/admin';
import { models, type ModelDef } from '@/lib/catalog/models';
import { pricesSound, typicalVideoRun } from '@/lib/catalog/price-examples';
import { tools } from '@/lib/catalog/tools';
import { hiddenPages, hiddenTools } from '@/lib/server/ready';
import { cheapestRun, type IsOpen, type PricedRun } from '@/lib/catalog/tool-prices';
import { publicPages, type PageGroup, type PublicPage } from '@/lib/seo/public-pages';
import { plans, topUpPacks } from '@/config/plans';
import { FREE_IMAGE_MAX, FREE_VIDEO_MAX } from '@/config/plan-models';
import { defaultPriceTable, quote, type PriceTable } from '@/config/pricing';
import { EDIT_FROM_SECONDS, editToolFrom } from '@/config/price-table';
import { COMPANY, LEGAL_PATHS } from '@/config/company';
import { LEGAL_TEXTS } from '@/lib/content/legal-texts.generated';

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
  L.push(`Models: every paid plan opens every model. The Free plan opens the everyday models; the costliest ones (an image model above ${FREE_IMAGE_MAX} credits, or a video model above ${FREE_VIDEO_MAX} credits, for one typical run) open from Basic.`, '');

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

  // every other tool: the same "from" price its /tools card shows (lib/catalog/tool-prices), and the run it prices
  const isOpen: IsOpen = (m) => open.some((x) => x.slug === m.slug);
  // tools that are not ready yet are left out until their flag is on (config/availability READY_FLAGS)
  const hidden = await hiddenTools();
  const toolRows = tools.filter((x) => x.category !== 'edit' && !hidden.includes(x.slug));
  if (toolRows.length) {
    L.push('## Tools', '', '| Tool | From | The run the price is for |', '|---|---|---|');
    for (const x of toolRows) {
      const best = cheapestRun(x.slug, table, isOpen);
      if (!best) continue;
      L.push(`| [${x.name.en}](${origin}/en/tools/${x.category}) | ${best.total} ✦ | ${describeRun(best.run, table)} |`);
    }
    L.push('');
  }

  // the same "from" price the /tools cards show (editToolFrom), and the unit price it comes from
  const editRows = tools.filter((x) => x.category === 'edit' && !hidden.includes(x.slug));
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

/** A tool's priced run in words: "Seedance 1 Lite, 5 s at 720p", "100 characters"… */
function describeRun(r: PricedRun, table: PriceTable): string {
  const p = r.params as Record<string, unknown>;
  const name = typeof p.model === 'string' ? models.find((m) => m.slug === p.model)?.name ?? null : null;
  const bits: string[] = [];
  if (r.tool === 'image.create') bits.push(`one image${p.resolution ? ` at ${p.resolution}` : ''}`);
  if (r.tool === 'apps.run') bits.push('one run');
  if (typeof p.duration === 'number') bits.push(`${p.duration} s${p.resolution ? ` at ${p.resolution}` : ''}${p.sound === false && typeof p.model === 'string' && pricesSound(p.model, table) ? ', without sound' : ''}`);
  if (typeof p.chars === 'number') bits.push(`${p.chars} characters`);
  if (r.tool === 'audio.clone') bits.push('plus the one-time voice setup');
  if (r.tool === 'mstudio.ad') bits.push('one ad');
  if (r.tool === 'film.shot') bits.push('one shot');
  return [name, bits.join(', ')].filter(Boolean).join(', ');
}

// ------------------------------------------------------------------------------------------------ /llms.txt
const GROUP: Record<PageGroup, [string, string]> = {
  start: ['Start here', 'ابدأ من هنا'],
  models: ['Models', 'الموديلات'],
  tools: ['Tools', 'الأدوات'],
  community: ['Community', 'المجتمع'],
  learn: ['Learn', 'تعلّم'],
  help: ['Help', 'المساعدة'],
  company: ['Company', 'الشركة'],
  legal: ['Legal', 'القانونية'],
};

/** The plan facts the intro states, from config/plans (never typed into the text). */
function planFacts() {
  const free = plans.find((p) => p.id === 'free');
  const paid = plans.filter((p) => p.priceMonthly > 0).sort((a, b) => a.priceMonthly - b.priceMonthly);
  return { daily: free?.dailyFreeCredits ?? 0, from: paid[0]?.priceMonthly ?? 0 };
}

/**
 * /llms.txt: every public page of the site (lib/seo/public-pages, the list the sitemap is built from), each with one
 * line on it. Models show whether they can be used right now (live switches); a new model, tool, article or page
 * appears here by itself.
 */
export async function llmsText(origin: string): Promise<string> {
  const { live } = await prices();
  const open = new Set(openModels(live).map((m) => m.slug));
  const [hidTools, hidPages] = await Promise.all([hiddenTools(), hiddenPages()]);
  const pages = publicPages(hidTools, hidPages);
  const facts = planFacts();
  const makers = [...new Set(openModels(live).map((m) => m.maker))];
  const en = (p: string) => `${origin}/en${p}`;
  const ar = (p: string) => `${origin}/ar${p}`;
  const L: string[] = [];

  L.push('# VINOM AI', '');
  L.push(`> VINOM AI is an AI creative studio in Arabic and English. People make images, videos, voice-overs, songs, product ads and short films with ${openModels(live).length} leading AI models (from ${makers.join(', ')}) in one place, with one credit balance. Prices are shown before every generation.`, '');
  L.push(`VINOM AI is operated by ${COMPANY.legalName} (Company No. ${COMPANY.number}, England and Wales). Every page exists in English (/en) and Arabic (/ar). Free accounts get ${facts.daily} credits a day; paid plans start at ${usd(facts.from)} a month.`, '');

  const line = (pg: PublicPage, url: string, locale: 'en' | 'ar') => {
    const soon = pg.model && !open.has(pg.model.slug) ? (locale === 'en' ? ' (coming soon)' : ' (قريباً)') : '';
    const by = pg.model && locale === 'en' ? `by ${pg.model.maker}. ` : '';
    return `- [${pg.title[locale]}](${url})${soon}: ${by}${pg.about[locale]}`;
  };

  for (const g of Object.keys(GROUP) as PageGroup[]) {
    const list = pages.filter((p) => p.group === g);
    if (!list.length) continue;
    if (g === 'models') {
      for (const kind of ['image', 'video', 'audio'] as const) {
        const ms = list.filter((p) => p.model?.kind === kind);
        if (!ms.length) continue;
        L.push(`## ${KIND[kind]} models`, '');
        for (const pg of ms) L.push(line(pg, en(pg.path), 'en'));
        L.push('');
      }
      continue;
    }
    L.push(`## ${GROUP[g][0]}`, '');
    for (const pg of list) L.push(line(pg, en(pg.path), 'en'));
    if (g === 'start') {
      L.push(`- [Pricing in Markdown](${origin}/pricing.md): the same prices as plain text for agents, generated from the live price table`);
      L.push(`- [Sign up](${en('/signup')}): create a free account`);
    }
    if (g === 'company') L.push(`- Email: ${COMPANY.email.support}`);
    L.push('');
  }

  L.push('## بالعربية', '');
  L.push(`> ڤينوم (VINOM AI) استوديو إبداعي بالذكاء الاصطناعي بالعربية والإنجليزية: صور وفيديو وتعليق صوتي وأغانٍ وإعلانات منتجات وأفلام قصيرة بأقوى الموديلات في مكان واحد وبرصيد واحد. السعر يظهر قبل كل توليد، والحساب المجاني فيه ${facts.daily} رصيد كل يوم.`, '');
  // every page that is not one item of a catalog (models, articles, posts: the English list above names them)
  for (const pg of pages.filter((p) => !p.model && !p.path.startsWith('/help/') && !p.path.startsWith('/blog/'))) {
    L.push(pg.path === LEGAL_PATHS.refunds ? `- [${pg.title.ar}](${ar(pg.path)}): ${refundSummary('ar')}` : line(pg, ar(pg.path), 'ar'));
  }
  L.push(`- [إنشاء حساب](${ar('/signup')}): حساب مجاني`, '');
  return L.join('\n');
}
