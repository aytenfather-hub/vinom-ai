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
  | 'upscale';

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
  durations?: number[]; // seconds (video/audio)
  maxImages?: number;
  speedSec: number; // typical generation time
  seed: string; // art seed for cover
  order: number;
  /** default on/off. In real mode the `models` table decides (admins switch models without a deploy). */
  enabled: boolean;
  comingSoon?: boolean;
  /** utility models (upscale, background removal) power edit tools and are not listed in model pickers */
  utility?: boolean;
  demo: boolean;
}

const IMG_RATIOS = ['1:1', '4:5', '3:4', '2:3', '9:16', '16:9', '3:2', '4:3', '21:9'];
const SEEDANCE_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'];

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
    speedSec: 8, seed: 'inkline', order: 2, enabled: false, demo: false,
  },
  {
    slug: 'seedream-4', name: 'Seedream 4', maker: 'ByteDance', kind: 'image', provider: 'replicate',
    description: { en: 'Sharp images up to 4K, with references.', ar: 'صور حادة حتى 4K مع صور مرجعية.' },
    long: {
      en: 'High-resolution generation and editing with up to 4 reference images; strong text and layouts.',
      ar: 'توليد وتعديل بدقة عالية مع حتى 4 صور مرجعية؛ قوي في النصوص والتصميم.',
    },
    capabilities: ['text-to-image', 'image-to-image'], tags: ['4k'], resolutions: ['1K', '2K', '4K'], aspectRatios: IMG_RATIOS, maxImages: 4,
    speedSec: 12, seed: 'lumen', order: 3, enabled: false, demo: false,
  },
  {
    slug: 'nano-banana', name: 'Nano Banana', maker: 'Google', kind: 'image', provider: 'replicate',
    description: { en: 'Edit images with words, keep faces consistent.', ar: 'عدّل الصور بالكلام مع ثبات الوجوه.' },
    long: {
      en: 'Instruction-based editing and generation: change outfits, swap backgrounds and merge references while keeping identity.',
      ar: 'تعديل وتوليد بالأوامر: غيّر الملابس، بدّل الخلفية، وادمج المراجع مع الحفاظ على الشخصية.',
    },
    capabilities: ['text-to-image', 'image-to-image'], tags: ['new'], resolutions: ['1K'], aspectRatios: IMG_RATIOS, maxImages: 1,
    speedSec: 10, seed: 'ember-edit', order: 4, enabled: false, demo: false,
  },
  {
    slug: 'flux-kontext-pro', name: 'FLUX.1 Kontext Pro', maker: 'Black Forest Labs', kind: 'image', provider: 'replicate',
    description: { en: 'Precise edits to one image from a short instruction.', ar: 'تعديلات دقيقة على صورة واحدة بأمر قصير.' },
    long: {
      en: 'Upload an image and describe the change: text replacement, object removal, restyling — the rest stays the same.',
      ar: 'ارفع صورة واكتب التعديل: تغيير نص، إزالة عنصر، تغيير الأسلوب — والباقي يفضل زي ما هو.',
    },
    capabilities: ['image-to-image'], tags: ['pro'], resolutions: ['1K'], aspectRatios: IMG_RATIOS, maxImages: 1,
    speedSec: 9, seed: 'ember-edit-2', order: 5, enabled: false, demo: false,
  },
  {
    slug: 'flux-1-1-pro', name: 'FLUX 1.1 Pro', maker: 'Black Forest Labs', kind: 'image', provider: 'replicate',
    description: { en: 'Premium photoreal quality.', ar: 'جودة فوتوغرافية احترافية.' },
    long: {
      en: 'Best FLUX quality for products, portraits and hero images.',
      ar: 'أفضل جودة FLUX للمنتجات والبورتريه والصور الرئيسية.',
    },
    capabilities: ['text-to-image'], tags: ['pro'], resolutions: ['1K'], aspectRatios: IMG_RATIOS, maxImages: 1,
    speedSec: 8, seed: 'lumen-2', order: 6, enabled: false, demo: false,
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
    capabilities: ['text-to-video', 'image-to-video'], tags: [], resolutions: ['720p', '1080p'], aspectRatios: ['16:9', '9:16', '1:1'],
    durations: [6, 10], speedSec: 120, seed: 'pulse', order: 11, enabled: false, demo: false,
  },
  {
    slug: 'kling-2-5-turbo', name: 'Kling 2.5 Turbo Pro', maker: 'Kuaishou', kind: 'video', provider: 'replicate',
    description: { en: 'Cinematic 1080p motion and camera moves.', ar: 'حركة سينمائية 1080p وحركات كاميرا.' },
    long: {
      en: 'Film-grade motion, camera control and strong prompt adherence; text or image to video.',
      ar: 'حركة بجودة سينمائية وتحكم بالكاميرا والتزام قوي بالوصف؛ من نص أو صورة.',
    },
    capabilities: ['text-to-video', 'image-to-video'], tags: ['pro'], resolutions: ['1080p'], aspectRatios: ['16:9', '9:16', '1:1'],
    durations: [5, 10], speedSec: 90, seed: 'drift', order: 12, enabled: false, demo: false,
  },
  {
    slug: 'seedance-1-pro', name: 'Seedance 1 Pro', maker: 'ByteDance', kind: 'video', provider: 'replicate',
    description: { en: 'Premium detail up to 1080p, multi-shot.', ar: 'تفاصيل احترافية حتى 1080p ومشاهد متعددة.' },
    long: {
      en: 'The higher-quality Seedance: richer detail, multi-shot storytelling, 480p or 1080p.',
      ar: 'نسخة Seedance الأعلى جودة: تفاصيل أغنى وقصص متعددة اللقطات، 480p أو 1080p.',
    },
    capabilities: ['text-to-video', 'image-to-video', 'multi-shot'], tags: ['pro'], resolutions: ['480p', '1080p'], aspectRatios: SEEDANCE_RATIOS,
    durations: [5, 10], speedSec: 90, seed: 'atlas', order: 13, enabled: false, demo: false,
  },
  {
    slug: 'veo-3-fast', name: 'Veo 3 Fast', maker: 'Google', kind: 'video', provider: 'replicate',
    description: { en: 'Video with native sound and speech.', ar: 'فيديو بصوت وكلام مدمج.' },
    long: {
      en: 'Generates the picture and its sound together: dialogue, ambience and effects, 8 seconds.',
      ar: 'يولّد الصورة والصوت معاً: حوار وأجواء ومؤثرات، 8 ثوانٍ.',
    },
    capabilities: ['text-to-video', 'image-to-video', 'sound'], tags: ['sound', 'pro'], resolutions: ['720p', '1080p'], aspectRatios: ['16:9', '9:16'],
    durations: [8], speedSec: 90, seed: 'atlas-2', order: 14, enabled: false, demo: false,
  },
  {
    slug: 'wan-animate', name: 'Wan 2.2 Animate', maker: 'Alibaba', kind: 'video', provider: 'replicate',
    description: { en: 'Transfer motion from a clip onto your character.', ar: 'انقل الحركة من مقطع إلى شخصيتك.' },
    long: {
      en: 'Motion control: a character image plus a reference motion video — the character re-performs the motion.',
      ar: 'التحكم بالحركة: صورة الشخصية مع فيديو حركة مرجعي — والشخصية تعيد أداء الحركة.',
    },
    capabilities: ['motion-transfer', 'video-edit'], tags: [], resolutions: ['720p'], aspectRatios: ['16:9', '9:16', '1:1'],
    durations: [5], speedSec: 120, seed: 'mimic', order: 15, enabled: false, comingSoon: true, demo: false,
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
    capabilities: ['music'], tags: [], resolutions: [], aspectRatios: [], durations: [15, 30, 60, 120], speedSec: 20, seed: 'score', order: 23, enabled: false, demo: false,
  },
  // ------------------------------------------------------------------ utility (edit tools; not in pickers)
  {
    slug: 'real-esrgan', name: 'Real-ESRGAN', maker: 'Open source', kind: 'image', provider: 'replicate', utility: true,
    description: { en: 'Upscale images 2× or 4×.', ar: 'تكبير الصور 2× أو 4×.' },
    long: { en: 'Image upscaler used by Edit → Upscale.', ar: 'أداة التكبير المستخدمة في التعديل ← التكبير.' },
    capabilities: ['upscale'], tags: [], resolutions: [], aspectRatios: [], speedSec: 6, seed: 'upscale', order: 90, enabled: false, demo: false,
  },
  {
    slug: 'bg-remover', name: 'Background Remover', maker: 'Open source', kind: 'image', provider: 'replicate', utility: true,
    description: { en: 'Remove the background from an image.', ar: 'إزالة خلفية الصورة.' },
    long: { en: 'Background removal used by Edit → Remove background.', ar: 'إزالة الخلفية المستخدمة في التعديل ← إزالة الخلفية.' },
    capabilities: [], tags: [], resolutions: [], aspectRatios: [], speedSec: 4, seed: 'bg', order: 91, enabled: false, demo: false,
  },
];

/** Which utility model powers each edit tool (edit.image params.tool). */
export const EDIT_TOOL_MODEL: Record<string, string> = { 'upscale-image': 'real-esrgan', 'remove-bg': 'bg-remover' };

export const getModel = (slug: string) => models.find((m) => m.slug === slug);
export const modelsByKind = (kind: MediaKind, includeSoon = false) =>
  models.filter((m) => m.kind === kind && !m.utility && (includeSoon || !m.comingSoon)).sort((a, b) => a.order - b.order);
export const activeModels = () => models.filter((m) => !m.comingSoon && !m.utility && m.enabled);
