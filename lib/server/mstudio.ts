import 'server-only';
import { z } from 'zod';
import { getDb, newId, nowIso } from './db';
import { owned } from './http';
import { hashStr, pickImage, pickVideo, sampleImages } from '@/lib/samples';
import type { Project } from '@/lib/types';
import {
  AD_TYPES, ASPECTS, BEATS, LANGUAGES, RESOLUTIONS, defaultBrief,
  type AdAnalysis, type AdBrief, type AdExport, type AdScene, type AdType, type Beat, type ChatMsg, type MarketingData, type MProject, type Promo, type ScrapedProduct,
} from '@/components/mstudio/types';

type Loc = 'en' | 'ar';
export const locOf = (v: unknown): Loc => (v === 'ar' ? 'ar' : 'en');

// ------------------------------------------------------------------ localized defaults (content, not UI chrome)
const BEAT_PROMPTS: Record<Loc, Record<Beat, (p: string) => string>> = {
  en: {
    hook: (p) => `Close-up hook: ${p} appears in one bold move, fast cut, ember rim light`,
    problem: () => 'The everyday frustration, shown honestly in a quick handheld moment',
    demo: (p) => `Hands-on demo of ${p}, smooth slider shot, clean background`,
    benefit: (p) => `The payoff: a happy customer using ${p}, warm natural light`,
    proof: () => 'Social proof: ratings and a short quote on screen',
    cta: (p) => `Hero pack shot of ${p} with the call to action`,
    custom: (p) => `Extra shot of ${p}`,
  },
  ar: {
    hook: (p) => `افتتاحية قريبة: يظهر ${p} بحركة جريئة واحدة، قطع سريع وإضاءة حافة جمرية`,
    problem: () => 'المشكلة اليومية بصدق في لقطة محمولة سريعة',
    demo: (p) => `عرض عملي لـ${p} بلقطة منزلقة ناعمة وخلفية نظيفة`,
    benefit: (p) => `النتيجة: عميل سعيد يستخدم ${p} في ضوء طبيعي دافئ`,
    proof: () => 'دليل اجتماعي: تقييمات واقتباس قصير على الشاشة',
    cta: (p) => `لقطة بطل لـ${p} مع دعوة لاتخاذ إجراء`,
    custom: (p) => `لقطة إضافية لـ${p}`,
  },
};
const PRODUCT_FALLBACK: Record<Loc, string> = { en: 'the product', ar: 'المنتج' };
const ELEMENTS: Record<Loc, { headline: string; cta: string; price: string }> = {
  en: { headline: 'Taste the first sip', cta: 'Shop now', price: '$24' },
  ar: { headline: 'تذوّق أول رشفة', cta: 'تسوّق الآن', price: '89 ر.س' },
};

const STRUCTURES: Record<AdType, Beat[]> = {
  'tv-spot': ['hook', 'demo', 'benefit', 'cta'],
  ugc: ['hook', 'problem', 'demo', 'cta'],
  unboxing: ['hook', 'demo', 'benefit', 'cta'],
  'hyper-motion': ['hook', 'demo', 'cta'],
  commercial: ['hook', 'problem', 'demo', 'benefit', 'cta'],
};

function splitDuration(total: number, n: number) {
  const base = Math.max(1, Math.floor(total / n));
  const arr = Array.from({ length: n }, () => base);
  let rest = total - base * n;
  for (let i = 0; rest > 0; i = (i + 1) % n, rest--) arr[i]++;
  return arr;
}

export function buildScenes(brief: AdBrief, locale: Loc): AdScene[] {
  const beats = STRUCTURES[brief.adType] ?? STRUCTURES.ugc;
  const name = brief.productName.trim() || PRODUCT_FALLBACK[locale];
  const durs = splitDuration(brief.duration, beats.length);
  return beats.map((beat, i) => ({ id: newId('scn'), beat, prompt: BEAT_PROMPTS[locale][beat](name), duration: durs[i] }));
}

export function defaultMarketingData(locale: Loc, partial?: Partial<AdBrief>, seedName?: string): MarketingData {
  const brief = { ...defaultBrief(), language: locale, ...partial } as AdBrief;
  if (!brief.productName && seedName) brief.productName = seedName;
  const el = ELEMENTS[locale];
  return {
    brief,
    scenes: buildScenes(brief, locale),
    elements: { ...el, showHeadline: true, showCta: true, showPrice: true },
    chat: [{ id: newId('msg'), role: 'assistant', key: 'welcome', at: nowIso() }],
    exports: [],
  };
}

/** Lazily attach studio data to a marketing project (seeded rows have none). */
export function ensureMarketing(p: Project, locale: Loc): MarketingData {
  if (!p.data || !(p.data as Partial<MarketingData>).brief) {
    p.data = defaultMarketingData(locale, {}, locale === 'ar' ? 'قهوة رمضان' : 'Ramadan coffee') as unknown as Record<string, unknown>;
  }
  return p.data as unknown as MarketingData;
}

export function refreshExports(d: MarketingData) {
  const now = Date.now();
  for (const e of d.exports) {
    if (e.status === 'done') continue;
    const el = now - Date.parse(e.createdAt);
    if (el < 900) { e.status = 'queued'; e.progress = 0; continue; }
    const p = Math.min(1, (el - 900) / e.durationMs);
    if (p >= 1) {
      const v = pickVideo(e.aspectRatio, e.id);
      e.status = 'done'; e.progress = 100; e.url = v.file; e.poster = v.poster;
    } else { e.status = 'rendering'; e.progress = Math.round(p * 99); }
  }
}

export function toMProject(p: Project, locale: Loc): MProject {
  const data = ensureMarketing(p, locale);
  refreshExports(data);
  return { id: p.id, name: p.name, kind: 'marketing', coverUrl: p.coverUrl, updatedAt: p.updatedAt, createdAt: p.createdAt, demo: p.demo, data };
}

// ------------------------------------------------------------------ validation
const str = (max: number) => z.string().max(max);
export const briefSchema = z.object({
  mode: z.enum(['product', 'app']),
  productName: str(120),
  description: str(2000),
  adType: z.enum(AD_TYPES as [AdType, ...AdType[]]),
  hook: str(200),
  setting: str(80),
  duration: z.number().int().min(5).max(30),
  aspectRatio: z.enum(ASPECTS),
  resolution: z.enum(RESOLUTIONS),
  language: z.enum(LANGUAGES),
  productImage: str(2048).nullable(),
  avatarId: str(40).nullable(),
}).partial();
export const sceneSchema = z.object({ id: str(64), beat: z.enum(BEATS), title: str(80).optional(), prompt: str(800), duration: z.number().int().min(1).max(15) });
export const elementsSchema = z.object({
  headline: str(80), cta: str(40), price: str(24), showHeadline: z.boolean(), showCta: z.boolean(), showPrice: z.boolean(),
}).partial();
export const patchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  brief: briefSchema.optional(),
  scenes: z.array(sceneSchema).min(1).max(12).optional(),
  elements: elementsSchema.optional(),
});
export const createSchema = z.object({ name: z.string().trim().max(80).optional(), brief: briefSchema.optional(), locale: z.enum(['en', 'ar']).optional() });
export const exportSchema = z.object({ format: z.enum(['mp4', 'mov', 'gif']), resolution: z.enum(RESOLUTIONS), captions: z.enum(['off', 'burned', 'srt']) });

// ------------------------------------------------------------------ director chat (scripted mock)
const has = (s: string, words: string[]) => words.some((w) => s.includes(w));

/** Applies a scripted edit to the project from a chat message. Returns the assistant reply (rendered client-side by key). */
export function directorReply(d: MarketingData, message: string, locale: Loc): ChatMsg {
  const m = message.toLowerCase();
  const name = d.brief.productName.trim() || PRODUCT_FALLBACK[locale];
  const total = () => d.scenes.reduce((n, s) => n + s.duration, 0);
  const reply = (key: string, vars: Record<string, string | number> = {}): ChatMsg => ({ id: newId('msg'), role: 'assistant', key, vars, at: nowIso() });

  if (has(m, ['shorter', 'faster', 'tighter', 'أقصر', 'أسرع', 'اختصر'])) {
    d.scenes.forEach((s) => { s.duration = Math.max(1, s.duration - 1); });
    return reply('shorter', { total: total() });
  }
  if (has(m, ['longer', 'slower', 'أطول', 'أبطأ'])) {
    d.scenes.forEach((s) => { s.duration = Math.min(15, s.duration + 1); });
    return reply('longer', { total: total() });
  }
  if (has(m, ['remove', 'delete', 'drop', 'احذف', 'أزل', 'شيل'])) {
    if (d.scenes.length <= 1) return reply('cantRemove');
    d.scenes.pop();
    return reply('removed', { n: d.scenes.length });
  }
  if (has(m, ['add', 'another', 'أضف', 'زد', 'ضيف'])) {
    if (d.scenes.length >= 12) return reply('tooMany');
    const beat: Beat = has(m, ['proof', 'review', 'rating', 'تقييم', 'آراء']) ? 'proof' : 'custom';
    const insertAt = Math.max(0, d.scenes.length - 1);
    d.scenes.splice(insertAt, 0, { id: newId('scn'), beat, prompt: beat === 'proof' ? BEAT_PROMPTS[locale].proof(name) : message.slice(0, 300), duration: 2 });
    return reply('added', { n: d.scenes.length });
  }
  if (has(m, ['swap', 'reorder', 'switch', 'بدّل', 'بدل', 'رتّب', 'رتب'])) {
    if (d.scenes.length >= 3) { const [a] = d.scenes.splice(1, 1); d.scenes.splice(2, 0, a); }
    return reply('reordered');
  }
  if (has(m, ['hook', 'opening', 'start', 'خطاف', 'افتتاح', 'البداية'])) {
    const first = d.scenes[0];
    first.prompt = locale === 'ar' ? `افتتاحية أجرأ: لقطة ماكرو لـ${name} مع قطع على الإيقاع في أول ثانية` : `Bolder opening: macro shot of ${name}, cut on the beat in the first second`;
    first.duration = Math.min(first.duration, 2);
    return reply('hook');
  }
  if (has(m, ['cta', 'call to action', 'button', 'دعوة', 'زر'])) {
    d.elements.cta = locale === 'ar' ? 'اطلبه اليوم' : 'Get yours today';
    d.elements.showCta = true;
    return reply('cta', { cta: d.elements.cta });
  }
  if (has(m, ['arabic', 'عربي', 'العربية'])) {
    d.brief.language = 'ar';
    return reply('arabic');
  }
  if (has(m, ['price', 'discount', 'سعر', 'خصم'])) {
    d.elements.showPrice = true;
    return reply('price', { price: d.elements.price });
  }
  // default: restyle every scene with the mood the user described
  const mood = message.trim().slice(0, 80);
  d.scenes.forEach((s) => { s.prompt = `${s.prompt.replace(/ — (Mood|الأجواء): .*$/, '')} — ${locale === 'ar' ? 'الأجواء' : 'Mood'}: ${mood}`; });
  return reply('restyled', { n: d.scenes.length });
}

// ------------------------------------------------------------------ URL to Ad (mock scrape)
const BENEFITS: Record<Loc, string[]> = {
  en: ['Ships in 24 hours', 'Made with natural ingredients', 'Loved by 10,000+ customers', '30-day easy returns', 'Award-winning design', 'Lasts all day'],
  ar: ['شحن خلال 24 ساعة', 'مكوّنات طبيعية', 'أكثر من 10,000 عميل راضٍ', 'إرجاع سهل خلال 30 يوماً', 'تصميم حائز على جوائز', 'يدوم طوال اليوم'],
};

export function scrapeProduct(rawUrl: string, locale: Loc): ScrapedProduct | null {
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`); } catch { return null; }
  if (!u.hostname.includes('.')) return null;
  const h = hashStr(u.href);
  const slug = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? '').replace(/\.[a-z]+$/i, '').replace(/[-_]+/g, ' ').trim();
  const brand = u.hostname.replace(/^www\./, '').split('.')[0];
  const title = (slug || brand).slice(0, 60);
  const name = title.replace(/\b\w/g, (c) => c.toUpperCase());
  const pool = sampleImages.filter((i) => i.ratio === '1:1' || i.ratio === '4:5');
  const images = [0, 1, 2].map((i) => pool[(h + i * 7) % pool.length].file);
  const b = BENEFITS[locale];
  return {
    url: u.href, host: u.hostname, name, price: String(19 + (h % 80)), currency: locale === 'ar' ? 'SAR' : 'USD', images,
    benefits: [b[h % b.length], b[(h + 2) % b.length], b[(h + 4) % b.length]],
  };
}

// ------------------------------------------------------------------ Ad reference (mock analysis)
export function analyzeAd(url: string): AdAnalysis {
  const h = hashStr(url);
  const dur = [10, 15, 20, 30][h % 4];
  const adType = AD_TYPES[h % AD_TYPES.length];
  const beats = STRUCTURES[adType];
  const cuts = +(0.6 + (h % 15) / 10).toFixed(1);
  const parts = splitDuration(dur, beats.length);
  let t = 0;
  return {
    id: newId('ana'),
    durationSec: dur,
    hook: ['problem', 'claim', 'question', 'beforeAfter', 'reveal', 'testimonial'][h % 6],
    adType,
    pacing: { cutsPerSec: cuts, label: cuts >= 1.4 ? 'fast' : cuts >= 0.9 ? 'medium' : 'slow' },
    beats: beats.map((beat, i) => { const s = t; t += parts[i]; return { beat, start: s, end: t }; }),
    score: 70 + (h % 28),
  };
}

// ------------------------------------------------------------------ exports
export function createExport(d: MarketingData, body: z.infer<typeof exportSchema>): AdExport {
  const e: AdExport = {
    id: newId('exp'), ...body, aspectRatio: d.brief.aspectRatio, createdAt: nowIso(), status: 'queued', progress: 0,
    durationMs: 5000 + (body.resolution === '4K' ? 4000 : body.resolution === '1080p' ? 2000 : 0) + (body.captions === 'burned' ? 1500 : 0),
  };
  d.exports.unshift(e);
  d.exports = d.exports.slice(0, 20);
  return e;
}

/** Display-only launch promo. The charge is always the server quote; this only drives the struck-through "was" price. */
export function currentPromo(): Promo {
  const end = new Date();
  end.setUTCDate(end.getUTCDate() + 3);
  end.setUTCHours(23, 59, 0, 0);
  return { active: true, percentOff: 40, endsAt: end.toISOString() };
}

export const coverFor = (seed: string, ratio = '16:9') => pickImage(ratio, seed).file;

/** Owner-checked lookup: other users' (or non-marketing) projects resolve to null → 404. */
export async function loadMarketing(user: { id: string }, params: Promise<{ id: string }>): Promise<Project | null> {
  const { id } = await params;
  const p = getDb().projects.get(id);
  return owned(p, user) && p.kind === 'marketing' ? p : null;
}
