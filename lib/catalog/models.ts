import type { L10n, MediaKind } from '@/lib/types';

/**
 * Model catalog shared by the browser and the server. The `models` table is seeded from this list
 * (scripts/gen-catalog-seed.mts) and, in real mode, decides which models are on and their live prices.
 * Pricing per unit: config/price-table.ts (defaults) → `pricing_rules` (live).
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
  | 'upscale'
  | 'inpaint'
  | 'outpaint';

export type ModelTag = 'new' | 'fast' | '4k' | 'pro' | 'sound' | 'arabic';

export interface ModelDef {
  slug: string;
  name: string;
  kind: MediaKind;
  /** primary provider (the router can fall back to another one; see lib/server/gen/routes.ts) */
  provider: 'replicate' | 'fal' | 'elevenlabs' | 'coming-soon';
  /** who makes the model (shown on the card) */
  maker: string;
  description: L10n;
  long: L10n;
  capabilities: Capability[];
  tags: ModelTag[];
  resolutions: string[];
  aspectRatios: string[];
  durations?: number[]; // seconds (video/audio) — the exact values the provider accepts
  /** resolutions that only allow some durations (Veo 3.1: 1080p is 8 s only) */
  durationsByRes?: Record<string, number[]>;
  /** the end frame works only up to this many seconds (Omni 1.2: 10 s) */
  endFrameMaxSec?: number;
  maxImages?: number;
  speedSec: number; // typical generation time
  seed: string; // art seed for cover
  order: number;
  /** default on/off. In real mode the `models` table decides (admins switch models without a deploy). */
  enabled: boolean;
  comingSoon?: boolean;
  /** the newer version that replaces this one: once that is on and this is off, pickers hide this one */
  supersededBy?: string;
  /** utility models (upscale, background removal) power edit tools and are not listed in model pickers */
  utility?: boolean;
  demo: boolean;
}

const IMG_RATIOS = ['1:1', '4:5', '3:4', '2:3', '9:16', '16:9', '3:2', '4:3', '21:9'];
const SEEDANCE_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'];
const NB3_RATIOS = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'];
const KLING_IMG_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9'];
/**
 * Every list below was checked on 25 Dec 2026 against the provider's own input schema (Replicate API
 * /v1/models/<owner>/<name> → openapi_schema, aspect_ratio enum). fal-only models that could not be checked
 * show only 16:9 / 9:16 / 1:1 until they are. tests/unit/aspect-ratios.test.ts keeps the lists and the adapters in step.
 */
const IDEO_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '4:5', '5:4'];
const VEO_DURS = [4, 6, 8];
const LONG_DURS = [5, 10, 15];

/**
 * Model catalog — real third-party models, shown under their real names (like Higgsfield), in VINOM's
 * look. Prices live in config/price-table.ts (defaults) and the `pricing_rules` table (live, admin-editable).
 * `enabled` here is the default for a fresh database: cheap models on, expensive ones off until approved.
 */
export const models: ModelDef[] = [
  // ------------------------------------------------------------------ image
  {
    slug: 'flux-schnell', name: 'FLUX.1 schnell', maker: 'Black Forest Labs', kind: 'image', provider: 'replicate',
    description: { en: 'Fast, low-cost images in a few seconds.', ar: 'صور سريعة ورخيصة في ثوانٍ.' },
    long: {
      en: 'The quickest FLUX model: great for ideas, thumbnails and fast iteration. Up to 4 images per run.',
      ar: 'أسرع موديل FLUX: ممتاز للأفكار والصور المصغّرة والتجربة السريعة. حتى 4 صور في المرة.',
    },
    capabilities: ['text-to-image'], tags: ['fast'], resolutions: ['1K'], aspectRatios: IMG_RATIOS, maxImages: 4,
    speedSec: 3, seed: 'ember-image', order: 1, enabled: true, demo: false,
  },
  {
    slug: 'flux-dev', name: 'FLUX.1 dev', maker: 'Black Forest Labs', kind: 'image', provider: 'replicate',
    description: { en: 'Higher detail, and image-to-image from a reference.', ar: 'تفاصيل أعلى، وتحويل صورة إلى صورة من مرجع.' },
    long: {
      en: 'More detail and better prompt following than schnell. Add a reference image to restyle or vary it.',
      ar: 'تفاصيل أكثر والتزام أفضل بالوصف من schnell. أضف صورة مرجعية لتغيير أسلوبها أو عمل نسخ منها.',
    },
    capabilities: ['text-to-image', 'image-to-image'], tags: [], resolutions: ['1K'], aspectRatios: IMG_RATIOS, maxImages: 4,
    speedSec: 8, seed: 'inkline', order: 2, enabled: true, demo: false,
  },
  {
    slug: 'seedream-4', name: 'Seedream 4', maker: 'ByteDance', kind: 'image', provider: 'replicate',
    description: { en: 'Sharp images up to 4K, with references.', ar: 'صور حادة حتى 4K مع صور مرجعية.' },
    long: {
      en: 'High-resolution generation and editing with up to 4 reference images; strong text and layouts.',
      ar: 'توليد وتعديل بدقة عالية مع حتى 4 صور مرجعية؛ قوي في النصوص والتصميم.',
    },
    capabilities: ['text-to-image', 'image-to-image'], tags: ['4k'], resolutions: ['1K', '2K', '4K'], aspectRatios: ['1:1', '3:4', '2:3', '9:16', '16:9', '3:2', '4:3', '21:9'], maxImages: 4,
    speedSec: 12, seed: 'lumen', order: 3, enabled: true, supersededBy: 'seedream-5-5', demo: false,
  },
  {
    slug: 'nano-banana', name: 'Nano Banana', maker: 'Google', kind: 'image', provider: 'replicate',
    description: { en: 'Edit images with words, keep faces consistent.', ar: 'عدّل الصور بالكلام مع ثبات الوجوه.' },
    long: {
      en: 'Instruction-based editing and generation: change outfits, swap backgrounds and merge references while keeping identity.',
      ar: 'تعديل وتوليد بالأوامر: غيّر الملابس، بدّل الخلفية، وادمج المراجع مع الحفاظ على الشخصية.',
    },
    capabilities: ['text-to-image', 'image-to-image'], tags: ['new'], resolutions: ['1K'], aspectRatios: IMG_RATIOS, maxImages: 1,
    speedSec: 10, seed: 'ember-edit', order: 4, enabled: true, supersededBy: 'nano-banana-3', demo: false,
  },
  {
    slug: 'flux-kontext-pro', name: 'FLUX.1 Kontext Pro', maker: 'Black Forest Labs', kind: 'image', provider: 'replicate',
    description: { en: 'Precise edits to one image from a short instruction.', ar: 'تعديلات دقيقة على صورة واحدة بأمر قصير.' },
    long: {
      en: 'Upload an image and describe the change: text replacement, object removal, restyling — the rest stays the same.',
      ar: 'ارفع صورة واكتب التعديل: تغيير نص، إزالة عنصر، تغيير الأسلوب — والباقي يفضل زي ما هو.',
    },
    capabilities: ['image-to-image'], tags: ['pro'], resolutions: ['1K'], aspectRatios: ['auto', ...IMG_RATIOS], maxImages: 1,
    speedSec: 9, seed: 'ember-edit-2', order: 5, enabled: true, demo: false,
  },
  {
    slug: 'flux-1-1-pro', name: 'FLUX 1.1 Pro', maker: 'Black Forest Labs', kind: 'image', provider: 'replicate',
    description: { en: 'Premium photoreal quality.', ar: 'جودة فوتوغرافية احترافية.' },
    long: {
      en: 'Best FLUX quality for products, portraits and hero images.',
      ar: 'أفضل جودة FLUX للمنتجات والبورتريه والصور الرئيسية.',
    },
    capabilities: ['text-to-image'], tags: ['pro'], resolutions: ['1K'], aspectRatios: ['1:1', '4:5', '3:4', '2:3', '9:16', '16:9', '3:2', '4:3'], maxImages: 1,
    speedSec: 8, seed: 'lumen-2', order: 6, enabled: true, supersededBy: 'flux-3-1', demo: false,
  },
  // ---- image, newest generation (Replicate official models; probed price + schema 2026-12-19)
  {
    slug: 'nano-banana-3', name: 'Nano Banana 3', maker: 'Google', kind: 'image', provider: 'replicate',
    description: { en: 'Google’s newest image model: edits, text and 4K.', ar: 'أحدث موديل صور من Google: تعديل ونصوص و4K.' },
    long: {
      en: 'Strong prompt following, readable text in images and precise edits from your reference images. 1K, 2K or 4K.',
      ar: 'التزام قوي بالوصف ونصوص واضحة داخل الصورة وتعديل دقيق من صورك المرجعية. 1K أو 2K أو 4K.',
    },
    capabilities: ['text-to-image', 'image-to-image'], tags: ['new', '4k'], resolutions: ['1K', '2K', '4K'], aspectRatios: NB3_RATIOS, maxImages: 1,
    speedSec: 15, seed: 'lumen-3', order: 7, enabled: true, demo: false,
  },
  {
    slug: 'flux-3-1', name: 'FLUX 3.1', maker: 'Black Forest Labs', kind: 'image', provider: 'replicate',
    description: { en: 'Sharp detail, clean typography, up to 10 references.', ar: 'تفاصيل حادة وخطوط نظيفة وحتى 10 صور مرجعية.' },
    long: {
      en: 'The newest FLUX in quality mode: fine detail, typography and consistent characters from up to 10 reference images. 1K, 2K or 4K.',
      ar: 'أحدث FLUX بوضع الجودة: تفاصيل دقيقة وخطوط وشخصيات ثابتة من حتى 10 صور مرجعية. 1K أو 2K أو 4K.',
    },
    capabilities: ['text-to-image', 'image-to-image'], tags: ['new', 'pro', '4k'], resolutions: ['1K', '2K', '4K'], aspectRatios: IMG_RATIOS, maxImages: 1,
    speedSec: 12, seed: 'ember-image-3', order: 8, enabled: true, demo: false,
  },
  {
    slug: 'kling-image-4', name: 'Kling Image 4.0', maker: 'Kuaishou', kind: 'image', provider: 'replicate',
    description: { en: '2K or 4K images, consistent characters from references.', ar: 'صور 2K أو 4K وشخصيات ثابتة من المراجع.' },
    long: {
      en: 'Kling’s image model: realistic 2K/4K images, up to 10 references for characters, products and style.',
      ar: 'موديل الصور من Kling: صور واقعية 2K/4K وحتى 10 مراجع للشخصيات والمنتجات والأسلوب.',
    },
    capabilities: ['text-to-image', 'image-to-image'], tags: ['new', '4k'], resolutions: ['2K', '4K'], aspectRatios: KLING_IMG_RATIOS, maxImages: 4,
    speedSec: 20, seed: 'drift-image', order: 9, enabled: true, demo: false,
  },
  {
    slug: 'ideogram-4-6', name: 'Ideogram 4.6', maker: 'Ideogram', kind: 'image', provider: 'replicate',
    description: { en: 'The best text inside images: posters, logos, ads.', ar: 'أفضل نصوص داخل الصور: بوسترات وشعارات وإعلانات.' },
    long: {
      en: 'Designed for typography: posters, logos, packaging and ads with clean lettering. 2K or 4K, edits from up to 5 images.',
      ar: 'مصمم للخطوط: بوسترات وشعارات وتغليف وإعلانات بكتابة نظيفة. 2K أو 4K، وتعديل من حتى 5 صور.',
    },
    capabilities: ['text-to-image', 'image-to-image'], tags: ['new'], resolutions: ['2K', '4K'], aspectRatios: IDEO_RATIOS, maxImages: 1,
    speedSec: 20, seed: 'glyph', order: 10, enabled: true, demo: false,
  },
  {
    slug: 'gpt-image-2-6', name: 'GPT Image 2.6', maker: 'OpenAI', kind: 'image', provider: 'replicate',
    description: { en: 'OpenAI’s image model: dense text and layouts.', ar: 'موديل الصور من OpenAI: نصوص كثيفة وتصاميم.' },
    long: {
      en: 'Plans before it draws: dense text, infographics, menus and complex layouts. Edits from your images too.',
      ar: 'يخطط قبل الرسم: نصوص كثيفة وإنفوجرافيك وقوائم وتصاميم معقدة. ويعدّل من صورك كمان.',
    },
    capabilities: ['text-to-image', 'image-to-image'], tags: ['new', 'pro'], resolutions: ['1K'], aspectRatios: ['1:1', '3:2', '2:3', '4:3', '3:4', '16:9', '9:16'], maxImages: 1,
    speedSec: 40, seed: 'glyph-2', order: 11, enabled: true, demo: false,
  },
  // ---- fal only — real tests passed 2026-12-19 (Seedream 5.5, Muse Image 2)
  {
    slug: 'seedream-5-5', name: 'Seedream 5.5', maker: 'ByteDance', kind: 'image', provider: 'fal',
    description: { en: 'ByteDance’s newest images, up to 2K, 10 references.', ar: 'أحدث صور ByteDance، حتى 2K و10 مراجع.' },
    long: { en: 'Text to image and edits with up to 10 references, 1K or 2K.', ar: 'من نص إلى صورة وتعديل بحتى 10 مراجع، 1K أو 2K.' },
    capabilities: ['text-to-image', 'image-to-image'], tags: ['new'], resolutions: ['1K', '2K'], aspectRatios: IMG_RATIOS, maxImages: 1,
    speedSec: 15, seed: 'lumen-4', order: 12, enabled: true, demo: false,
  },
  {
    slug: 'muse-image-2', name: 'Muse Image 2', maker: 'Meta', kind: 'image', provider: 'fal',
    description: { en: 'Meta’s image model: clean text, 10 references.', ar: 'موديل الصور من Meta: كتابة نظيفة و10 مراجع.' },
    long: { en: 'Low-cost images with clean lettering, combining up to 10 references.', ar: 'صور بسعر منخفض بكتابة نظيفة، وتدمج حتى 10 مراجع.' },
    capabilities: ['text-to-image', 'image-to-image'], tags: ['new', 'fast'], resolutions: ['1K'], aspectRatios: IMG_RATIOS, maxImages: 1,
    speedSec: 10, seed: 'glyph-3', order: 13, enabled: true, demo: false,
  },
  // ------------------------------------------------------------------ video
  {
    slug: 'seedance-1-lite', name: 'Seedance 1 Lite', maker: 'ByteDance', kind: 'video', provider: 'replicate',
    description: { en: 'Affordable text or image to video, 5–10 s.', ar: 'فيديو من نص أو صورة بسعر مناسب، 5–10 ثوانٍ.' },
    long: {
      en: 'Smooth motion and good prompt following at a low price. Start from text or animate your image; 480p to 1080p.',
      ar: 'حركة ناعمة والتزام جيد بالوصف بسعر منخفض. ابدأ من نص أو حرّك صورتك؛ من 480p إلى 1080p.',
    },
    capabilities: ['text-to-video', 'image-to-video'], tags: ['fast'], resolutions: ['480p', '720p', '1080p'], aspectRatios: SEEDANCE_RATIOS,
    durations: [5, 10], speedSec: 45, seed: 'ember-motion', order: 10, enabled: true, demo: false,
  },
  {
    slug: 'hailuo-02', name: 'Hailuo 02', maker: 'MiniMax', kind: 'video', provider: 'replicate',
    description: { en: 'Realistic physics and motion.', ar: 'حركة وفيزياء واقعية.' },
    long: {
      en: 'Strong physics and human motion, 6 or 10 seconds, up to 1080p.',
      ar: 'فيزياء وحركة بشرية قوية، 6 أو 10 ثوانٍ، حتى 1080p.',
    },
    capabilities: ['text-to-video', 'image-to-video'], tags: [], resolutions: ['720p', '1080p'], aspectRatios: ['16:9'],
    durations: [6, 10], speedSec: 120, seed: 'pulse', order: 11, enabled: true, supersededBy: 'minimax-h3', demo: false,
  },
  {
    slug: 'kling-2-5-turbo', name: 'Kling 2.5 Turbo Pro', maker: 'Kuaishou', kind: 'video', provider: 'replicate',
    description: { en: 'Cinematic 1080p motion and camera moves.', ar: 'حركة سينمائية 1080p وحركات كاميرا.' },
    long: {
      en: 'Film-grade motion, camera control and strong prompt adherence; text or image to video.',
      ar: 'حركة بجودة سينمائية وتحكم بالكاميرا والتزام قوي بالوصف؛ من نص أو صورة.',
    },
    capabilities: ['text-to-video', 'image-to-video'], tags: ['pro'], resolutions: ['1080p'], aspectRatios: ['16:9', '9:16', '1:1'],
    durations: [5, 10], speedSec: 90, seed: 'drift', order: 12, enabled: true, supersededBy: 'kling-4-5', demo: false,
  },
  {
    slug: 'seedance-1-pro', name: 'Seedance 1 Pro', maker: 'ByteDance', kind: 'video', provider: 'replicate',
    description: { en: 'Premium detail up to 1080p, multi-shot.', ar: 'تفاصيل احترافية حتى 1080p ومشاهد متعددة.' },
    long: {
      en: 'The higher-quality Seedance: richer detail, multi-shot storytelling, 480p or 1080p.',
      ar: 'نسخة Seedance الأعلى جودة: تفاصيل أغنى وقصص متعددة اللقطات، 480p أو 1080p.',
    },
    capabilities: ['text-to-video', 'image-to-video', 'multi-shot'], tags: ['pro'], resolutions: ['480p', '1080p'], aspectRatios: SEEDANCE_RATIOS,
    durations: [5, 10], speedSec: 90, seed: 'atlas', order: 13, enabled: true, supersededBy: 'seedance-2-6', demo: false,
  },
  {
    slug: 'veo-3-fast', name: 'Veo 3 Fast', maker: 'Google', kind: 'video', provider: 'replicate',
    description: { en: 'Video with native sound and speech.', ar: 'فيديو بصوت وكلام مدمج.' },
    long: {
      en: 'Generates the picture and its sound together: dialogue, ambience and effects, 8 seconds.',
      ar: 'يولّد الصورة والصوت معاً: حوار وأجواء ومؤثرات، 8 ثوانٍ.',
    },
    capabilities: ['text-to-video', 'image-to-video', 'sound'], tags: ['sound', 'pro'], resolutions: ['720p', '1080p'], aspectRatios: ['16:9', '9:16'],
    durations: [8], speedSec: 90, seed: 'atlas-2', order: 14, enabled: false, supersededBy: 'veo-3-1-fast', demo: false,
  },
  {
    slug: 'wan-animate', name: 'Wan 2.2 Animate', maker: 'Alibaba', kind: 'video', provider: 'replicate',
    description: { en: 'Transfer motion from a clip onto your character.', ar: 'انقل الحركة من مقطع إلى شخصيتك.' },
    long: {
      en: 'Motion control: a character image plus a reference motion video — the character re-performs the motion.',
      ar: 'التحكم بالحركة: صورة الشخصية مع فيديو حركة مرجعي — والشخصية تعيد أداء الحركة.',
    },
    capabilities: ['motion-transfer', 'video-edit'], tags: [], resolutions: ['720p'], aspectRatios: [],
    durations: [3, 4, 5, 6, 7, 8, 9, 10], speedSec: 300, seed: 'mimic', order: 15, enabled: true, demo: false,
  },
  // ---- video, newest generation (Replicate official models; probed price + schema 2026-12-19)
  {
    slug: 'veo-3-1', name: 'Veo 3.1', maker: 'Google', kind: 'video', provider: 'replicate',
    description: { en: 'Google’s best video, with native sound and speech.', ar: 'أفضل فيديو من Google، بصوت وكلام مدمج.' },
    long: {
      en: 'Cinematic quality with dialogue, ambience and effects generated together. Start and end frames, 4/6/8 s, 720p or 1080p (1080p is 8 s).',
      ar: 'جودة سينمائية مع حوار وأجواء ومؤثرات تتولد معاً. إطار بداية ونهاية، 4/6/8 ثوانٍ، 720p أو 1080p (1080p بـ8 ثوانٍ).',
    },
    capabilities: ['text-to-video', 'image-to-video', 'start-end-frame', 'sound'], tags: ['new', 'sound', 'pro'], resolutions: ['720p', '1080p'], aspectRatios: ['16:9', '9:16'],
    durations: VEO_DURS, durationsByRes: { '1080p': [8] }, speedSec: 120, seed: 'atlas-3', order: 16, enabled: true, demo: false,
  },
  {
    slug: 'veo-3-1-fast', name: 'Veo 3.1 Fast', maker: 'Google', kind: 'video', provider: 'replicate',
    description: { en: 'Veo 3.1 quality, faster and cheaper, with sound.', ar: 'جودة Veo 3.1 أسرع وأرخص، مع الصوت.' },
    long: {
      en: 'The faster Veo 3.1: sound and speech, start and end frames, 4/6/8 s, 720p or 1080p (1080p is 8 s).',
      ar: 'نسخة Veo 3.1 الأسرع: صوت وكلام، إطار بداية ونهاية، 4/6/8 ثوانٍ، 720p أو 1080p (1080p بـ8 ثوانٍ).',
    },
    capabilities: ['text-to-video', 'image-to-video', 'start-end-frame', 'sound'], tags: ['new', 'sound', 'fast'], resolutions: ['720p', '1080p'], aspectRatios: ['16:9', '9:16'],
    durations: VEO_DURS, durationsByRes: { '1080p': [8] }, speedSec: 60, seed: 'atlas-4', order: 17, enabled: true, demo: false,
  },
  {
    slug: 'veo-3-1-lite', name: 'Veo 3.1 Lite', maker: 'Google', kind: 'video', provider: 'replicate',
    description: { en: 'The lowest-cost Veo, silent.', ar: 'أرخص نسخة من Veo، بدون صوت.' },
    long: {
      en: 'Veo 3.1 motion at the lowest price, without sound. Start and end frames, 4/6/8 s, 720p or 1080p (1080p is 8 s).',
      ar: 'حركة Veo 3.1 بأقل سعر، بدون صوت. إطار بداية ونهاية، 4/6/8 ثوانٍ، 720p أو 1080p (1080p بـ8 ثوانٍ).',
    },
    capabilities: ['text-to-video', 'image-to-video', 'start-end-frame'], tags: ['new', 'fast'], resolutions: ['720p', '1080p'], aspectRatios: ['16:9', '9:16'],
    durations: VEO_DURS, durationsByRes: { '1080p': [8] }, speedSec: 60, seed: 'atlas-5', order: 18, enabled: false, demo: false,
  },
  {
    slug: 'kling-4-5', name: 'Kling 4.5', maker: 'Kuaishou', kind: 'video', provider: 'replicate',
    description: { en: 'Kling’s newest: up to 15 s, start and end frames.', ar: 'أحدث Kling: حتى 15 ثانية، إطار بداية ونهاية.' },
    long: {
      en: 'Film-grade motion and camera work, 5/10/15 s, 480p or 1080p, start and end frames.',
      ar: 'حركة وكاميرا بجودة سينمائية، 5/10/15 ثانية، 480p أو 1080p، إطار بداية ونهاية.',
    },
    capabilities: ['text-to-video', 'image-to-video', 'start-end-frame'], tags: ['new', 'pro'], resolutions: ['480p', '1080p'], aspectRatios: ['16:9', '9:16', '1:1', '21:9'],
    durations: LONG_DURS, speedSec: 120, seed: 'drift-2', order: 19, enabled: true, demo: false,
  },
  {
    slug: 'omni-1-2', name: 'Gemini Omni 1.2 Flash', maker: 'Google', kind: 'video', provider: 'replicate',
    description: { en: 'Up to 4K and 15 s, image or text to video.', ar: 'حتى 4K و15 ثانية، من صورة أو نص.' },
    long: {
      en: 'Google’s Omni video model: 720p to 4K, 5/10/15 s, start frame plus an end frame up to 10 s.',
      ar: 'موديل الفيديو Omni من Google: من 720p إلى 4K، 5/10/15 ثانية، إطار بداية وإطار نهاية حتى 10 ثوانٍ.',
    },
    capabilities: ['text-to-video', 'image-to-video', 'start-end-frame'], tags: ['new', '4k'], resolutions: ['720p', '1080p', '4K'], aspectRatios: ['16:9', '9:16'],
    durations: LONG_DURS, endFrameMaxSec: 10, speedSec: 90, seed: 'prism', order: 20, enabled: true, demo: false,
  },
  {
    slug: 'minimax-h3', name: 'MiniMax H3', maker: 'MiniMax', kind: 'video', provider: 'replicate',
    description: { en: 'Realistic motion and physics, 768p or 2K.', ar: 'حركة وفيزياء واقعية، 768p أو 2K.' },
    long: {
      en: 'The successor to Hailuo: strong human motion and physics, 5/10/15 s, 768p or 2K, start and end frames.',
      ar: 'خليفة Hailuo: حركة بشرية وفيزياء قوية، 5/10/15 ثانية، 768p أو 2K، إطار بداية ونهاية.',
    },
    capabilities: ['text-to-video', 'image-to-video', 'start-end-frame'], tags: ['new'], resolutions: ['768p', '2K'], aspectRatios: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
    durations: LONG_DURS, speedSec: 120, seed: 'pulse-2', order: 21, enabled: true, demo: false,
  },
  {
    slug: 'minimax-h3-lite', name: 'MiniMax H3 Lite', maker: 'MiniMax', kind: 'video', provider: 'replicate',
    description: { en: 'Low-cost H3, 480p or 768p.', ar: 'H3 بسعر منخفض، 480p أو 768p.' },
    long: {
      en: 'H3 motion at a low price: 5/10/15 s, 480p or 768p, start and end frames.',
      ar: 'حركة H3 بسعر منخفض: 5/10/15 ثانية، 480p أو 768p، إطار بداية ونهاية.',
    },
    capabilities: ['text-to-video', 'image-to-video', 'start-end-frame'], tags: ['new', 'fast'], resolutions: ['480p', '768p'], aspectRatios: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
    durations: LONG_DURS, speedSec: 90, seed: 'pulse-3', order: 22, enabled: true, demo: false,
  },
  {
    slug: 'happywan', name: 'HappyWan', maker: 'Alibaba', kind: 'video', provider: 'replicate',
    description: { en: 'Video with sound, up to 15 s, 1080p.', ar: 'فيديو بصوت، حتى 15 ثانية، 1080p.' },
    long: {
      en: 'Alibaba’s newest Wan: video and its sound together, 5/10/15 s, 480p to 1080p, start and end frames.',
      ar: 'أحدث Wan من Alibaba: الفيديو وصوته معاً، 5/10/15 ثانية، من 480p إلى 1080p، إطار بداية ونهاية.',
    },
    capabilities: ['text-to-video', 'image-to-video', 'start-end-frame', 'sound'], tags: ['new', 'sound'], resolutions: ['480p', '720p', '1080p'], aspectRatios: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
    durations: LONG_DURS, speedSec: 120, seed: 'mimic-2', order: 23, enabled: true, demo: false,
  },
  {
    slug: 'wan-3', name: 'Wan 3.0', maker: 'Alibaba', kind: 'video', provider: 'replicate',
    description: { en: 'Low-cost video up to 15 s, 1080p.', ar: 'فيديو بسعر منخفض حتى 15 ثانية، 1080p.' },
    long: {
      en: 'Wan 3.0: text or image to video, 5/10/15 s, 480p to 1080p, silent.',
      ar: 'Wan 3.0: من نص أو صورة، 5/10/15 ثانية، من 480p إلى 1080p، بدون صوت.',
    },
    capabilities: ['text-to-video', 'image-to-video'], tags: ['new', 'fast'], resolutions: ['480p', '720p', '1080p'], aspectRatios: ['16:9', '9:16', '1:1', '4:3', '3:4'],
    durations: LONG_DURS, speedSec: 120, seed: 'mimic-3', order: 24, enabled: true, demo: false,
  },
  // ---- fal only — Grok/Muse/MAGI real tests passed 2026-12-19; Seedance 2.6 waits for its test
  {
    slug: 'seedance-2-6', name: 'Seedance 2.6', maker: 'ByteDance', kind: 'video', provider: 'fal',
    description: { en: 'ByteDance’s best video: sound, 4K, references.', ar: 'أفضل فيديو من ByteDance: صوت و4K ومراجع.' },
    long: { en: 'Start and end frames, references, native sound (Arabic among 11 languages), 720p to 4K.', ar: 'إطار بداية ونهاية ومراجع وصوت مدمج (العربي ضمن 11 لغة)، من 720p إلى 4K.' },
    capabilities: ['text-to-video', 'image-to-video', 'start-end-frame', 'sound'], tags: ['new', 'pro', 'sound', '4k'], resolutions: ['720p', '1080p', '4K'], aspectRatios: ['16:9', '9:16', '1:1'],
    durations: LONG_DURS, speedSec: 150, seed: 'atlas-6', order: 25, enabled: true, demo: false,
  },
  {
    slug: 'grok-imagine-1-5', name: 'Grok Imagine 1.5', maker: 'xAI', kind: 'video', provider: 'fal',
    description: { en: 'xAI video with sound, up to 15 s.', ar: 'فيديو xAI بالصوت، حتى 15 ثانية.' },
    long: { en: 'Text or image to video with sound, 480p to 1080p.', ar: 'من نص أو صورة إلى فيديو بالصوت، من 480p إلى 1080p.' },
    capabilities: ['text-to-video', 'image-to-video', 'sound'], tags: ['new', 'sound'], resolutions: ['480p', '720p', '1080p'], aspectRatios: ['16:9', '9:16', '1:1'],
    durations: LONG_DURS, speedSec: 90, seed: 'nova', order: 26, enabled: true, demo: false,
  },
  {
    slug: 'grok-imagine-1-5-lite', name: 'Grok Imagine 1.5 Lite', maker: 'xAI', kind: 'video', provider: 'fal',
    description: { en: 'Low-cost Grok video with sound.', ar: 'فيديو Grok بالصوت بسعر منخفض.' },
    long: { en: 'The cheaper Grok Imagine: sound included, 480p or 720p.', ar: 'نسخة Grok Imagine الأرخص: بالصوت، 480p أو 720p.' },
    capabilities: ['text-to-video', 'image-to-video', 'sound'], tags: ['new', 'fast', 'sound'], resolutions: ['480p', '720p'], aspectRatios: ['16:9', '9:16', '1:1'],
    durations: LONG_DURS, speedSec: 60, seed: 'nova-2', order: 27, enabled: true, demo: false,
  },
  {
    slug: 'muse-video-2', name: 'Muse Video 2', maker: 'Meta', kind: 'video', provider: 'fal',
    description: { en: 'Meta video with sound, 720p.', ar: 'فيديو Meta بالصوت، 720p.' },
    long: { en: 'Text, image or references to video with sound, 720p.', ar: 'من نص أو صورة أو مراجع إلى فيديو بالصوت، 720p.' },
    capabilities: ['text-to-video', 'image-to-video', 'sound'], tags: ['new', 'sound'], resolutions: ['720p'], aspectRatios: ['16:9', '9:16', '1:1'],
    durations: LONG_DURS, speedSec: 120, seed: 'muse', order: 28, enabled: true, demo: false,
  },
  {
    slug: 'magi-2', name: 'MAGI-2', maker: 'Sand AI', kind: 'video', provider: 'fal',
    description: { en: '1080p video with sound and frames.', ar: 'فيديو 1080p بالصوت والإطارات.' },
    long: { en: 'Start and end frames, references and sound, 1080p.', ar: 'إطار بداية ونهاية ومراجع وصوت، 1080p.' },
    capabilities: ['text-to-video', 'image-to-video', 'start-end-frame', 'sound'], tags: ['new', 'sound'], resolutions: ['1080p'], aspectRatios: ['16:9', '9:16', '1:1'],
    durations: LONG_DURS, speedSec: 150, seed: 'magi', order: 29, enabled: true, demo: false,
  },
  // ------------------------------------------------------------------ audio (ElevenLabs)
  {
    slug: 'eleven-flash-v2-5', name: 'ElevenLabs Flash v2.5', maker: 'ElevenLabs', kind: 'audio', provider: 'elevenlabs',
    description: { en: 'Fast, natural speech in Arabic and English.', ar: 'كلام طبيعي وسريع بالعربي والإنجليزي.' },
    long: {
      en: 'Low-latency text to speech in 30+ languages including Arabic. Pick a voice and paste your script.',
      ar: 'تحويل نص إلى كلام بسرعة في أكثر من 30 لغة منها العربية. اختر صوتاً والصق النص.',
    },
    capabilities: ['tts'], tags: ['arabic', 'fast'], resolutions: [], aspectRatios: [], speedSec: 3, seed: 'voxa', order: 20, enabled: true, demo: false,
  },
  {
    slug: 'eleven-v3', name: 'ElevenLabs v3', maker: 'ElevenLabs', kind: 'audio', provider: 'elevenlabs',
    description: { en: 'The most expressive voices, emotion and tone.', ar: 'أكثر الأصوات تعبيراً بالمشاعر والنبرة.' },
    long: {
      en: 'Expressive speech with emotion and delivery control — best for ads, stories and Arabic narration.',
      ar: 'كلام معبّر مع تحكم بالمشاعر والأداء — الأفضل للإعلانات والقصص والتعليق العربي.',
    },
    capabilities: ['tts', 'voice-clone'], tags: ['arabic', 'new'], resolutions: [], aspectRatios: [], speedSec: 6, seed: 'voxa-2', order: 21, enabled: true, demo: false,
  },
  {
    slug: 'eleven-sfx', name: 'ElevenLabs Sound Effects', maker: 'ElevenLabs', kind: 'audio', provider: 'elevenlabs',
    description: { en: 'Sound effects from a short description.', ar: 'مؤثرات صوتية من وصف قصير.' },
    long: {
      en: 'Whooshes, impacts, ambiences and UI sounds generated on demand, up to 10 seconds.',
      ar: 'مؤثرات اندفاع وارتطام وأجواء وأصوات واجهات عند الطلب، حتى 10 ثوانٍ.',
    },
    capabilities: ['sfx'], tags: ['fast'], resolutions: [], aspectRatios: [], durations: [2, 5, 10], speedSec: 4, seed: 'foley', order: 22, enabled: true, demo: false,
  },
  {
    slug: 'eleven-music', name: 'ElevenLabs Music', maker: 'ElevenLabs', kind: 'audio', provider: 'elevenlabs',
    description: { en: 'Original music by genre, mood and length.', ar: 'موسيقى أصلية حسب النوع والمزاج والمدة.' },
    long: {
      en: 'Compose background tracks, jingles and stingers. Describe the genre, mood, tempo and instruments.',
      ar: 'ألّف موسيقى خلفية وجينغل ومقاطع قصيرة. صف النوع والمزاج والإيقاع والآلات.',
    },
    capabilities: ['music'], tags: [], resolutions: [], aspectRatios: [], durations: [15, 30, 60, 120], speedSec: 20, seed: 'score', order: 23, enabled: true, demo: false,
  },
  {
    slug: 'minimax-music-2-6', name: 'MiniMax Music 2.6', maker: 'MiniMax', kind: 'audio', provider: 'replicate',
    description: { en: 'Full songs with sung lyrics, in Arabic too.', ar: 'أغاني كاملة بكلمات مغنّاة، حتى بالعربي.' },
    long: {
      en: 'Write or generate lyrics with [Verse] and [Chorus] tags and describe the style; MiniMax sings it. One song per run.',
      ar: 'اكتب الكلمات أو خلّي ڤينوم يكتبها بوسوم [Verse] و[Chorus] وصف الأسلوب، وMiniMax يغنّيها. أغنية وحدة في كل تشغيلة.',
    },
    capabilities: ['music'], tags: ['new'], resolutions: [], aspectRatios: [], speedSec: 60, seed: 'chorus', order: 24, enabled: true, demo: false,
  },
  // ------------------------------------------------------------------ utility (edit tools; not in pickers)
  {
    slug: 'real-esrgan', name: 'Real-ESRGAN', maker: 'Open source', kind: 'image', provider: 'replicate', utility: true,
    description: { en: 'Upscale images 2× or 4×.', ar: 'تكبير الصور 2× أو 4×.' },
    long: { en: 'Image upscaler used by Edit → Upscale.', ar: 'أداة التكبير المستخدمة في التعديل ← التكبير.' },
    capabilities: ['upscale'], tags: [], resolutions: [], aspectRatios: [], speedSec: 6, seed: 'upscale', order: 90, enabled: true, demo: false,
  },
  {
    slug: 'flux-fill-pro', name: 'FLUX.1 Fill Pro', maker: 'Black Forest Labs', kind: 'image', provider: 'replicate', utility: true,
    description: { en: 'Repaint the part of an image you brush over.', ar: 'أعد رسم الجزء الذي تلوّنه من الصورة.' },
    long: { en: 'Inpainting used by Edit → Inpaint.', ar: 'إعادة الرسم المستخدمة في التعديل ← إعادة الرسم.' },
    capabilities: ['inpaint'], tags: [], resolutions: [], aspectRatios: [], speedSec: 15, seed: 'inpaint', order: 92, enabled: true, demo: false,
  },
  {
    slug: 'bria-expand', name: 'Bria Expand', maker: 'Bria', kind: 'image', provider: 'replicate', utility: true,
    description: { en: 'Extend an image beyond its edges.', ar: 'وسّع الصورة خارج حدودها.' },
    long: { en: 'Outpainting used by Edit → Outpaint.', ar: 'التوسيع المستخدم في التعديل ← توسيع الصورة.' },
    capabilities: ['outpaint'], tags: [], resolutions: [], aspectRatios: [], speedSec: 15, seed: 'outpaint', order: 93, enabled: true, demo: false,
  },
  {
    slug: 'topaz-video-upscale', name: 'Topaz Video Upscale', maker: 'Topaz Labs', kind: 'video', provider: 'fal', utility: true,
    description: { en: 'Sharpen a video to 1080p or 4K.', ar: 'ارفع دقة الفيديو إلى 1080p أو 4K.' },
    long: { en: 'Video upscaler used by Edit → Upscale video.', ar: 'أداة تكبير الفيديو المستخدمة في التعديل ← تكبير الفيديو.' },
    capabilities: ['upscale'], tags: [], resolutions: [], aspectRatios: [], speedSec: 120, seed: 'upscale-video', order: 94, enabled: true, demo: false,
  },
  {
    slug: 'bg-remover', name: 'Background Remover', maker: 'Open source', kind: 'image', provider: 'replicate', utility: true,
    description: { en: 'Remove the background from an image.', ar: 'إزالة خلفية الصورة.' },
    long: { en: 'Background removal used by Edit → Remove background.', ar: 'إزالة الخلفية المستخدمة في التعديل ← إزالة الخلفية.' },
    capabilities: [], tags: [], resolutions: [], aspectRatios: [], speedSec: 4, seed: 'bg', order: 91, enabled: true, demo: false,
  },
  {
    slug: 'eleven-scribe', name: 'ElevenLabs Scribe', maker: 'ElevenLabs', kind: 'audio', provider: 'elevenlabs', utility: true,
    description: { en: 'Speech to text with word timings, for subtitles.', ar: 'تحويل الكلام لنص بتوقيت كل كلمة، للترجمة على الفيديو.' },
    long: { en: 'Speech recognition used by the video editor’s auto subtitles (Arabic and English).', ar: 'التعرّف على الكلام المستخدم في الترجمة التلقائية بمحرر الفيديو (عربي وإنجليزي).' },
    capabilities: [], tags: [], resolutions: [], aspectRatios: [], speedSec: 20, seed: 'subtitles', order: 92, enabled: true, demo: false,
  },
  {
    slug: 'kling-lip-sync', name: 'Kling Lip-Sync', maker: 'Kuaishou', kind: 'video', provider: 'replicate', utility: true,
    description: { en: 'Make the person in a video say your voice file — any language.', ar: 'خلّي الشخص في الفيديو ينطق ملف الصوت حقك — بأي لغة.' },
    long: { en: 'Lip-sync used by Video → Edit → Lip sync: a 2–10 s clip (720p or more) and an audio file.', ar: 'مزامنة الشفاه المستخدمة في الفيديو ← تعديل ← مزامنة الشفاه: مقطع 2–10 ثواني (720p أو أعلى) وملف صوت.' },
    capabilities: [], tags: [], resolutions: [], aspectRatios: [], speedSec: 90, seed: 'lipsync', order: 93, enabled: true, demo: false,
  },
  {
    slug: 'eleven-dub', name: 'ElevenLabs Dubbing', maker: 'ElevenLabs', kind: 'video', provider: 'elevenlabs', utility: true,
    description: { en: 'Translate the speech in a video into another language, in the same voices.', ar: 'ترجم الكلام في الفيديو للغة ثانية، بنفس الأصوات.' },
    long: { en: 'Dubbing used by Audio → Dub & Translate: one video up to 2 minutes.', ar: 'الدبلجة المستخدمة في الصوت ← دبلجة وترجمة: فيديو واحد حتى دقيقتين.' },
    capabilities: [], tags: [], resolutions: [], aspectRatios: [], speedSec: 120, seed: 'dubbing', order: 94, enabled: true, demo: false,
  },
];

/** Which utility model powers each edit tool (edit.image params.tool). */
export const EDIT_TOOL_MODEL: Record<string, string> = { 'upscale-image': 'real-esrgan', 'remove-bg': 'bg-remover', inpaint: 'flux-fill-pro', outpaint: 'bria-expand', 'upscale-video': 'topaz-video-upscale', relight: 'nano-banana' };

export const getModel = (slug: string) => models.find((m) => m.slug === slug);
/** The exact durations a video model accepts at a resolution (the studio shows only these; the server enforces them). */
export const durationsFor = (m: Pick<ModelDef, 'durations' | 'durationsByRes'>, resolution?: string) =>
  (resolution && m.durationsByRes?.[resolution]) || m.durations || [];
export const modelsByKind = (kind: MediaKind, includeSoon = false) =>
  models.filter((m) => m.kind === kind && !m.utility && (includeSoon || !m.comingSoon)).sort((a, b) => a.order - b.order);
export const activeModels = () => models.filter((m) => !m.comingSoon && !m.utility && m.enabled);
