import type { L10n, ToolCategory } from '@/lib/types';
import { staffOnlySection } from '@/config/availability';
import { toolFromCost } from './tool-prices';

/**
 * Tool directory (used by /tools, /app explore grid, ⌘K search, admin).
 * `fromCost` ("from ✦ X") is set from quote() below; the real cost is always computed by config/pricing.ts.
 */
export interface ToolDef {
  slug: string;
  category: ToolCategory;
  name: L10n;
  description: L10n;
  href: string; // in-app route (without locale)
  icon: string; // lucide icon name (see components/ui/icon.tsx)
  fromCost: number;
  seed: string;
  tags?: ('new' | 'popular' | 'pro')[];
}

const t = (
  slug: string,
  category: ToolCategory,
  en: string,
  ar: string,
  den: string,
  dar: string,
  href: string,
  icon: string,
  fromCost: number,
  tags?: ToolDef['tags'],
): ToolDef => ({ slug, category, name: { en, ar }, description: { en: den, ar: dar }, href, icon, fromCost, seed: slug, tags });

/** The model "Edit with Words" opens: an image-to-image model (the card's "from" price is its run). */
export const EDIT_IMAGE_MODEL = 'muse-image-2';

const allTools: ToolDef[] = [
  // ---------------- Image
  t('create-image', 'image', 'Create Image', 'إنشاء صورة', 'Turn a prompt into images in any style or ratio.', 'حوّل الوصف إلى صور بأي نمط أو نسبة.', '/app/image', 'image', 0, ['popular']),
  t('edit-image', 'image', 'Edit with Words', 'تعديل بالكلام', 'Describe the change and keep everything else.', 'صف التعديل وحافظ على الباقي.', `/app/image?model=${EDIT_IMAGE_MODEL}`, 'wand', 0, ['new']),
  t('product-shot', 'image', 'Product Shot', 'صورة منتج', 'Studio-quality product photos from one picture.', 'صور منتجات باحترافية الاستوديو من صورة واحدة.', '/app/apps/product-shot', 'package', 0),
  t('portrait', 'image', 'Pro Portrait', 'بورتريه احترافي', 'Professional headshots from a selfie.', 'صور شخصية احترافية من سيلفي.', '/app/apps/headshot', 'user', 0),
  t('character-image', 'image', 'Character Image', 'صورة بالشخصية', 'Generate images with your saved @character.', 'ولّد صوراً بشخصيتك المحفوظة @.', '/app/characters', 'smile', 0),
  // ---------------- Video
  t('create-video', 'video', 'Create Video', 'إنشاء فيديو', 'Text or image to video with presets and sound.', 'نص أو صورة إلى فيديو مع قوالب وصوت.', '/app/video', 'video', 0, ['popular']),
  t('image-to-video', 'video', 'Animate Image', 'تحريك صورة', 'Bring any still image to life.', 'أعطِ الحياة لأي صورة ثابتة.', '/app/video?mode=image', 'play', 0),
  t('start-end-frame', 'video', 'Start & End Frame', 'إطار بداية ونهاية', 'Control exactly how a shot begins and ends.', 'تحكّم ببداية اللقطة ونهايتها بدقة.', '/app/video?frames=1', 'film', 0),
  t('edit-video', 'video', 'Edit Video', 'تعديل فيديو', 'Extend, replace objects, swap backgrounds.', 'أطِل الفيديو، استبدل العناصر، غيّر الخلفية.', '/app/video?tab=edit', 'scissors', 0, ['new']),
  t('motion-control', 'video', 'Motion Control', 'التحكم بالحركة', 'Transfer moves from a clip to your character.', 'انقل الحركة من مقطع إلى شخصيتك.', '/app/video?tab=motion', 'move', 0),
  t('lip-sync', 'video', 'Lip Sync', 'مزامنة الشفاه', 'Make any face speak your audio.', 'اجعل أي وجه ينطق صوتك.', '/app/video?tab=edit&op=lipsync', 'mic', 0),
  t('ad-video', 'video', 'Product to Ad', 'من منتج إلى إعلان', 'Generate ad videos from a product photo.', 'ولّد إعلانات فيديو من صورة منتج.', '/app/marketing', 'megaphone', 0, ['popular']),
  t('url-to-ad', 'video', 'URL to Ad', 'من رابط إلى إعلان', 'Paste a product link, get a ready ad.', 'الصق رابط منتج واحصل على إعلان جاهز.', '/app/marketing/url-to-ad', 'link', 0, ['new']),
  t('film', 'video', 'Film Studio', 'استوديو الأفلام', 'Storyboard, shots and timeline into one film.', 'لوحة قصة ولقطات وخط زمني في فيلم واحد.', '/app/film', 'clapperboard', 0, ['pro']),
  // ---------------- Audio
  t('tts', 'audio', 'Text to Speech', 'نص إلى كلام', 'Natural voices, including Arabic dialects.', 'أصوات طبيعية تشمل اللهجات العربية.', '/app/audio?tab=tts', 'audio-lines', 0),
  t('voice-clone', 'audio', 'Voice Clone', 'استنساخ صوت', 'Clone your own voice with explicit consent.', 'استنسخ صوتك بموافقة صريحة.', '/app/audio?tab=clone', 'fingerprint', 0),
  t('music', 'audio', 'Music', 'موسيقى', 'Royalty-free tracks by genre and mood.', 'مقاطع موسيقية بدون حقوق حسب النوع والمزاج.', '/app/audio?tab=music', 'music', 0),
  t('sfx', 'audio', 'Sound Effects', 'مؤثرات صوتية', 'Any sound from a short description.', 'أي صوت من وصف قصير.', '/app/audio?tab=sfx', 'volume', 0),
  t('dubbing', 'audio', 'Dub & Translate', 'دبلجة وترجمة', 'Translate a video into another language.', 'ترجم فيديو إلى لغة أخرى.', '/app/audio?tab=dub', 'languages', 0),
  // ---------------- Edit
  t('upscale-image', 'edit', 'Upscale Image', 'تكبير جودة الصورة', 'Sharpen and enlarge up to 4×.', 'وضوح وتكبير حتى 4 أضعاف.', '/app/edit/upscale-image', 'maximize', 0),
  t('upscale-video', 'edit', 'Upscale Video', 'تكبير جودة الفيديو', 'Enhance video up to 4K.', 'حسّن الفيديو حتى 4K.', '/app/edit/upscale-video', 'monitor-up', 0),
  t('remove-bg', 'edit', 'Remove Background', 'إزالة الخلفية', 'Clean cut-outs in one tap.', 'قص نظيف بضغطة واحدة.', '/app/edit/remove-bg', 'eraser', 0),
  t('inpaint', 'edit', 'Remove & Fill', 'إزالة وتعبئة', 'Brush over anything to remove or replace it.', 'لوّن فوق أي شيء لإزالته أو استبداله.', '/app/edit/inpaint', 'brush', 0),
  t('outpaint', 'edit', 'Expand Image', 'توسيع الصورة', 'Extend the canvas beyond the frame.', 'وسّع الصورة خارج حدودها.', '/app/edit/outpaint', 'expand', 0),
  t('relight', 'edit', 'Relight', 'إعادة الإضاءة', 'Change lighting direction and mood.', 'غيّر اتجاه الإضاءة والأجواء.', '/app/edit/relight', 'sun', 0),
  t('stabilize', 'edit', 'Stabilize', 'تثبيت الاهتزاز', 'Smooth out shaky footage.', 'نعّم اللقطات المهتزة.', '/app/edit/stabilize', 'crosshair', 0),
  t('color', 'edit', 'Color Grade', 'تصحيح الألوان', 'Cinematic looks and auto color fix.', 'مظاهر سينمائية وتصحيح ألوان تلقائي.', '/app/edit/color', 'palette', 0),
  t('reframe', 'edit', 'Reframe to 9:16', 'إعادة تأطير 9:16', 'Smart crop for Reels, TikTok and Shorts.', 'قص ذكي للريلز وتيك توك وشورتس.', '/app/edit/reframe', 'smartphone', 0),
  t('compress', 'edit', 'Compress Video', 'ضغط الفيديو', 'Smaller files, same look.', 'حجم أصغر بنفس الجودة.', '/app/edit/compress', 'archive', 0),
];

/**
 * Every "from" price is worked out by quote() from the price table (lib/catalog/tool-prices), never typed by hand.
 * These are the code-table prices; pages on the server show the live table's (lib/server/display-prices).
 */
for (const x of allTools) x.fromCost = toolFromCost(x.slug);

/** Tool lists (home, /tools, ⌘K): staff-only studios are left out on the real site until they are ready. */
export const tools: ToolDef[] = allTools.filter((x) => !staffOnlySection(x.href));
/** Order of the tool categories everywhere (the /tools page, the sitemap, llms.txt). */
export const TOOL_CATEGORY_ORDER: ToolCategory[] = ['video', 'image', 'audio', 'edit'];
export const toolsByCategory = (c: ToolCategory) => tools.filter((x) => x.category === c);
export const getTool = (slug: string) => tools.find((x) => x.slug === slug);

/** Edit tools that have their own page under /app/edit/[tool] */
export const editTools = ['upscale-image', 'upscale-video', 'remove-bg', 'inpaint', 'outpaint', 'relight', 'stabilize', 'color', 'reframe', 'compress'] as const;
export type EditToolSlug = (typeof editTools)[number];
