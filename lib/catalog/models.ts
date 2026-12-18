import type { L10n, MediaKind } from '@/lib/types';

/**
 * Model catalog (Phase 1 = DEMO models, clearly marked).
 * In Phase 2 this becomes the `models` table, editable from /admin/models.
 * Pricing per unit lives in config/pricing.ts (single source for cost).
 */
export type Capability =
  | 'text-to-image'
  | 'image-to-image'
  | 'text-to-video'
  | 'image-to-video'
  | 'start-end-frame'
  | 'multi-shot'
  | 'sound'
  | 'motion-transfer'
  | 'video-edit'
  | 'tts'
  | 'voice-clone'
  | 'music'
  | 'sfx'
  | 'upscale';

export type ModelTag = 'new' | 'fast' | '4k' | 'pro' | 'sound' | 'arabic';

export interface ModelDef {
  slug: string;
  name: string;
  kind: MediaKind;
  provider: string; // 'mock' in phase 1
  description: L10n;
  long: L10n;
  capabilities: Capability[];
  tags: ModelTag[];
  resolutions: string[];
  aspectRatios: string[];
  durations?: number[]; // seconds (video/audio)
  maxImages?: number;
  speedSec: number; // typical generation time (mock)
  seed: string; // art seed for cover
  order: number;
  enabled: boolean;
  comingSoon?: boolean;
  demo: boolean;
}

const IMG_RATIOS = ['1:1', '4:5', '3:4', '2:3', '9:16', '16:9', '3:2', '4:3', '21:9'];
const VID_RATIOS = ['auto', '16:9', '9:16', '1:1', '4:5', '21:9'];

export const models: ModelDef[] = [
  {
    slug: 'ember-image-2',
    name: 'Ember Image 2',
    kind: 'image',
    provider: 'mock',
    description: { en: 'Fast, sharp everyday images with great prompt following.', ar: 'صور يومية سريعة وحادة تلتزم بالوصف بدقة.' },
    long: {
      en: 'Our default image model. Balanced for speed and quality, strong typography, reliable faces and hands. Ideal for social posts, thumbnails and fast iteration.',
      ar: 'موديل الصور الافتراضي عندنا. متوازن بين السرعة والجودة، ممتاز في كتابة النصوص داخل الصورة والوجوه والأيدي. مثالي للمنشورات والصور المصغّرة والتجربة السريعة.',
    },
    capabilities: ['text-to-image', 'image-to-image'],
    tags: ['new', 'fast'],
    resolutions: ['1K', '2K', '4K'],
    aspectRatios: IMG_RATIOS,
    maxImages: 4,
    speedSec: 5,
    seed: 'ember-image',
    order: 1,
    enabled: true,
    demo: true,
  },
  {
    slug: 'lumen-xl',
    name: 'Lumen XL',
    kind: 'image',
    provider: 'mock',
    description: { en: 'Photoreal detail up to 4K for products and portraits.', ar: 'واقعية فوتوغرافية بتفاصيل حتى 4K للمنتجات والبورتريه.' },
    long: {
      en: 'Built for realism: skin texture, materials, reflections and studio lighting. Best for product shots, fashion and editorial portraits.',
      ar: 'مصمم للواقعية: ملمس البشرة والخامات والانعكاسات وإضاءة الاستوديو. الأفضل لصور المنتجات والأزياء والبورتريه.',
    },
    capabilities: ['text-to-image', 'image-to-image'],
    tags: ['4k', 'pro'],
    resolutions: ['1K', '2K', '4K'],
    aspectRatios: IMG_RATIOS,
    maxImages: 4,
    speedSec: 8,
    seed: 'lumen',
    order: 2,
    enabled: true,
    demo: true,
  },
  {
    slug: 'inkline',
    name: 'Inkline',
    kind: 'image',
    provider: 'mock',
    description: { en: 'Illustration, anime, posters and graphic design.', ar: 'رسوم توضيحية وأنمي وبوسترات وتصميم جرافيك.' },
    long: {
      en: 'A stylised model tuned for illustration, flat vector, anime, comic and poster layouts with clean line work.',
      ar: 'موديل فني مضبوط للرسوم التوضيحية والفيكتور والأنمي والكوميكس والبوسترات بخطوط نظيفة.',
    },
    capabilities: ['text-to-image', 'image-to-image'],
    tags: [],
    resolutions: ['1K', '2K'],
    aspectRatios: IMG_RATIOS,
    maxImages: 4,
    speedSec: 6,
    seed: 'inkline',
    order: 3,
    enabled: true,
    demo: true,
  },
  {
    slug: 'ember-edit',
    name: 'Ember Edit',
    kind: 'image',
    provider: 'mock',
    description: { en: 'Edit any image with words and up to 4 references.', ar: 'عدّل أي صورة بالكلام ومع حتى 4 صور مرجعية.' },
    long: {
      en: 'Instruction-based editing: change outfits, swap backgrounds, merge references and keep identity consistent across edits.',
      ar: 'تعديل بالأوامر: غيّر الملابس، بدّل الخلفية، ادمج المراجع، وحافظ على ثبات الشخصية بين التعديلات.',
    },
    capabilities: ['image-to-image'],
    tags: ['new'],
    resolutions: ['1K', '2K'],
    aspectRatios: IMG_RATIOS,
    maxImages: 4,
    speedSec: 7,
    seed: 'ember-edit',
    order: 4,
    enabled: true,
    demo: true,
  },
  {
    slug: 'ember-motion-2',
    name: 'Ember Motion 2',
    kind: 'video',
    provider: 'mock',
    description: { en: 'Text or image to video with native sound.', ar: 'من نص أو صورة إلى فيديو مع صوت مدمج.' },
    long: {
      en: 'Our flagship video model: smooth motion, start and end frames, optional native audio and strong prompt adherence from 3 to 15 seconds.',
      ar: 'موديل الفيديو الرئيسي عندنا: حركة ناعمة، إطار بداية ونهاية، صوت مدمج اختياري، والتزام قوي بالوصف من 3 إلى 15 ثانية.',
    },
    capabilities: ['text-to-video', 'image-to-video', 'start-end-frame', 'sound', 'multi-shot'],
    tags: ['new', 'sound'],
    resolutions: ['480p', '720p', '1080p'],
    aspectRatios: VID_RATIOS,
    durations: [3, 5, 8, 10, 15],
    speedSec: 12,
    seed: 'ember-motion',
    order: 5,
    enabled: true,
    demo: true,
  },
  {
    slug: 'drift-cinema',
    name: 'Drift Cinema',
    kind: 'video',
    provider: 'mock',
    description: { en: 'Cinematic camera moves and multi-shot scenes.', ar: 'حركات كاميرا سينمائية ومشاهد متعددة اللقطات.' },
    long: {
      en: 'Designed for filmmakers: dolly, crane, orbit and handheld presets, consistent characters across shots and film-grade color.',
      ar: 'مصمم لصنّاع الأفلام: حركات دولي وكرين ودوران وكاميرا محمولة، شخصيات ثابتة بين اللقطات وألوان سينمائية.',
    },
    capabilities: ['text-to-video', 'image-to-video', 'multi-shot', 'start-end-frame'],
    tags: ['pro'],
    resolutions: ['720p', '1080p'],
    aspectRatios: VID_RATIOS,
    durations: [5, 8, 10],
    speedSec: 16,
    seed: 'drift',
    order: 6,
    enabled: true,
    demo: true,
  },
  {
    slug: 'pulse-fast',
    name: 'Pulse Fast',
    kind: 'video',
    provider: 'mock',
    description: { en: 'Quick, low-cost drafts to test ideas.', ar: 'مسودات سريعة ورخيصة لتجربة الأفكار.' },
    long: {
      en: 'Draft quality at a fraction of the cost. Iterate on timing and composition, then re-render the winner with a premium model.',
      ar: 'جودة مسودة بجزء بسيط من التكلفة. جرّب التوقيت والتكوين ثم أعد توليد الأفضل بموديل احترافي.',
    },
    capabilities: ['text-to-video', 'image-to-video'],
    tags: ['fast'],
    resolutions: ['480p', '720p'],
    aspectRatios: VID_RATIOS,
    durations: [3, 5, 8],
    speedSec: 7,
    seed: 'pulse',
    order: 7,
    enabled: true,
    demo: true,
  },
  {
    slug: 'atlas-4k',
    name: 'Atlas 4K',
    kind: 'video',
    provider: 'mock',
    description: { en: 'Premium 1080p and 4K video with sound.', ar: 'فيديو احترافي بدقة 1080p و 4K مع صوت.' },
    long: {
      en: 'Highest fidelity for ads and hero shots: fine textures, physically plausible motion and synced sound effects.',
      ar: 'أعلى جودة للإعلانات واللقطات الرئيسية: تفاصيل دقيقة وحركة واقعية ومؤثرات صوتية متزامنة.',
    },
    capabilities: ['text-to-video', 'image-to-video', 'sound', 'start-end-frame'],
    tags: ['4k', 'pro', 'sound'],
    resolutions: ['1080p', '4K'],
    aspectRatios: VID_RATIOS,
    durations: [5, 8, 10],
    speedSec: 20,
    seed: 'atlas',
    order: 8,
    enabled: true,
    demo: true,
  },
  {
    slug: 'mimic',
    name: 'Mimic',
    kind: 'video',
    provider: 'mock',
    description: { en: 'Transfer motion from any clip onto your character.', ar: 'انقل الحركة من أي مقطع إلى شخصيتك.' },
    long: {
      en: 'Motion control: upload a character image and a reference motion video; Mimic re-performs the motion with your character.',
      ar: 'التحكم بالحركة: ارفع صورة الشخصية وفيديو حركة مرجعي، وMimic يعيد أداء الحركة بشخصيتك.',
    },
    capabilities: ['motion-transfer', 'video-edit'],
    tags: [],
    resolutions: ['720p', '1080p'],
    aspectRatios: VID_RATIOS,
    durations: [3, 5, 8, 10],
    speedSec: 14,
    seed: 'mimic',
    order: 9,
    enabled: true,
    demo: true,
  },
  {
    slug: 'voxa',
    name: 'Voxa Voice',
    kind: 'audio',
    provider: 'mock',
    description: { en: 'Natural speech in 30+ voices, including Arabic dialects.', ar: 'كلام طبيعي بأكثر من 30 صوتاً بينها لهجات عربية.' },
    long: {
      en: 'Text to speech, voice cloning (with consent) and dubbing. Gulf, Levantine, Egyptian and MSA Arabic voices.',
      ar: 'نص إلى كلام، واستنساخ صوت (بموافقة صريحة)، ودبلجة. أصوات خليجية وشامية ومصرية وفصحى.',
    },
    capabilities: ['tts', 'voice-clone'],
    tags: ['arabic'],
    resolutions: [],
    aspectRatios: [],
    speedSec: 4,
    seed: 'voxa',
    order: 10,
    enabled: true,
    demo: true,
  },
  {
    slug: 'score',
    name: 'Score',
    kind: 'audio',
    provider: 'mock',
    description: { en: 'Royalty-free music by genre, mood and length.', ar: 'موسيقى بدون حقوق حسب النوع والمزاج والمدة.' },
    long: {
      en: 'Compose background tracks, jingles and stingers up to 3 minutes. Pick genre, mood, tempo and instruments.',
      ar: 'ألّف موسيقى خلفية وجينغل ومقاطع قصيرة حتى 3 دقائق. اختر النوع والمزاج والإيقاع والآلات.',
    },
    capabilities: ['music'],
    tags: [],
    resolutions: [],
    aspectRatios: [],
    durations: [15, 30, 60, 120, 180],
    speedSec: 9,
    seed: 'score',
    order: 11,
    enabled: true,
    demo: true,
  },
  {
    slug: 'foley',
    name: 'Foley',
    kind: 'audio',
    provider: 'mock',
    description: { en: 'Sound effects from a short description.', ar: 'مؤثرات صوتية من وصف قصير.' },
    long: {
      en: 'Whooshes, impacts, ambiences and UI sounds generated on demand, with variations.',
      ar: 'مؤثرات اندفاع وارتطام وأجواء وأصوات واجهات تُولّد عند الطلب مع عدة نسخ.',
    },
    capabilities: ['sfx'],
    tags: ['fast'],
    resolutions: [],
    aspectRatios: [],
    durations: [2, 5, 10],
    speedSec: 3,
    seed: 'foley',
    order: 12,
    enabled: true,
    demo: true,
  },
  // ---- Coming soon (real models, to be connected via API in Phase 4) — no logos used.
  ...(
    [
      ['kling', 'Kling', 'video'],
      ['veo', 'Google Veo', 'video'],
      ['seedance', 'Seedance', 'video'],
      ['flux', 'FLUX', 'image'],
    ] as const
  ).map(
    ([slug, name, kind], i): ModelDef => ({
      slug,
      name,
      kind,
      provider: 'coming-soon',
      description: { en: 'Coming soon via our provider integrations.', ar: 'قريباً عبر تكامل المزوّدين.' },
      long: {
        en: 'This third-party model will be available once provider integrations launch. Pricing will be shown before you generate.',
        ar: 'سيتوفر هذا الموديل من طرف ثالث عند إطلاق تكامل المزوّدين. ستظهر التكلفة قبل التوليد.',
      },
      capabilities: kind === 'image' ? ['text-to-image'] : ['text-to-video', 'image-to-video'],
      tags: [],
      resolutions: [],
      aspectRatios: [],
      speedSec: 0,
      seed: slug,
      order: 100 + i,
      enabled: false,
      comingSoon: true,
      demo: true,
    }),
  ),
];

export const getModel = (slug: string) => models.find((m) => m.slug === slug);
export const modelsByKind = (kind: MediaKind, includeSoon = false) =>
  models.filter((m) => m.kind === kind && (includeSoon || !m.comingSoon)).sort((a, b) => a.order - b.order);
export const activeModels = () => models.filter((m) => !m.comingSoon && m.enabled);
