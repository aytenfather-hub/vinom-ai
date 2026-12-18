import type { L10n } from '@/lib/types';
import { sampleImages, sampleVideos } from '@/lib/samples';

/**
 * Mini-apps (one-click effects). Every run goes through POST /api/generations with
 * tool 'apps.run' and params { app: slug, outputs } — the server prices it (config/pricing.ts).
 */
export const appCategories = ['seasonal', 'product', 'portrait', 'art', 'photo', 'video'] as const;
export type AppCategory = (typeof appCategories)[number];

export interface MiniApp {
  slug: string;
  name: L10n;
  tagline: L10n;
  category: AppCategory;
  /** what the runner asks for */
  input: 'image' | 'text' | 'image+text';
  /** text is mandatory (text-only apps always require it) */
  textRequired?: boolean;
  textLabel?: L10n;
  textPlaceholder?: L10n;
  kind: 'image' | 'video';
  /** cover from the demo sample set */
  cover: string;
  ratio: string;
  styles: L10n[];
  tags?: ('new' | 'popular')[];
}

const img = (i: number) => sampleImages[i - 1].file;
const vid = (i: number) => sampleVideos[i - 1].poster;
const L = (en: string, ar: string): L10n => ({ en, ar });

export const miniApps: MiniApp[] = [
  {
    slug: 'ramadan-lantern', name: L('Ramadan Lantern Glow', 'وهج فانوس رمضان'), tagline: L('Bathe any photo in warm fanoos light and crescent bokeh.', 'أضف لصورتك ضوء الفانوس الدافئ وهلالاً في الخلفية.'),
    category: 'seasonal', input: 'image', kind: 'image', cover: img(7), ratio: '1:1', tags: ['popular'],
    styles: [L('Golden fanoos', 'فانوس ذهبي'), L('Night souk', 'سوق ليلي'), L('Crescent sky', 'سماء الهلال')],
  },
  {
    slug: 'product-shot', name: L('Product on Podium', 'منتج على منصة'), tagline: L('Studio product photos on marble, sand or velvet — from one picture.', 'صور منتجات احترافية على رخام أو رمل أو مخمل من صورة واحدة.'),
    category: 'product', input: 'image', kind: 'image', cover: img(4), ratio: '1:1', tags: ['popular'],
    styles: [L('Marble', 'رخام'), L('Sand dune', 'كثيب رملي'), L('Velvet', 'مخمل'), L('Water ripple', 'تموّج الماء')],
  },
  {
    slug: 'headshot', name: L('Headshot Booth', 'كشك الصور الشخصية'), tagline: L('Professional headshots from a casual selfie.', 'صور شخصية احترافية من سيلفي عادي.'),
    category: 'portrait', input: 'image', kind: 'image', cover: img(11), ratio: '4:5', tags: ['popular'],
    styles: [L('Studio grey', 'استوديو رمادي'), L('Office bokeh', 'مكتب بخلفية ضبابية'), L('Golden outdoor', 'خارجي ذهبي')],
  },
  {
    slug: 'sketch-render', name: L('Sketch to Render', 'من رسم إلى تصميم'), tagline: L('Turn a rough sketch into a finished render.', 'حوّل رسمة سريعة إلى تصميم نهائي.'),
    category: 'art', input: 'image+text', kind: 'image', cover: img(6), ratio: '1:1', tags: ['new'],
    textLabel: L('What is it? (optional)', 'ما هذا؟ (اختياري)'), textPlaceholder: L('e.g. a modern villa with a courtyard', 'مثال: فيلا حديثة بفناء داخلي'),
    styles: [L('Photoreal', 'واقعي'), L('Clay model', 'مجسّم طيني'), L('Watercolour', 'ألوان مائية')],
  },
  {
    slug: 'photo-revive', name: L('Old Photo Revive', 'إحياء الصور القديمة'), tagline: L('Repair scratches, sharpen faces and add natural colour.', 'أصلح الخدوش، وضّح الوجوه وأضف ألواناً طبيعية.'),
    category: 'photo', input: 'image', kind: 'image', cover: img(16), ratio: '9:16',
    styles: [L('Restore + colour', 'ترميم وتلوين'), L('Restore only', 'ترميم فقط')],
  },
  {
    slug: 'talking-portrait', name: L('Talking Portrait', 'صورة ناطقة'), tagline: L('Make a portrait speak your line, with natural lip sync.', 'اجعل الصورة تنطق جملتك بمزامنة شفاه طبيعية.'),
    category: 'video', input: 'image+text', textRequired: true, kind: 'video', cover: vid(2), ratio: '9:16', tags: ['new'],
    textLabel: L('What should they say?', 'ماذا تقول الصورة؟'), textPlaceholder: L('e.g. Welcome to our new store!', 'مثال: أهلاً بكم في متجرنا الجديد!'),
    styles: [L('Warm', 'دافئ'), L('Excited', 'متحمّس'), L('Calm', 'هادئ')],
  },
  {
    slug: 'neon-calligraphy', name: L('Neon Calligraphy', 'خط عربي بالنيون'), tagline: L('Your word as glowing calligraphy on a night wall.', 'كلمتك بخط عربي مضيء على جدار ليلي.'),
    category: 'art', input: 'text', textRequired: true, kind: 'image', cover: img(8), ratio: '1:1', tags: ['popular'],
    textLabel: L('Word or name', 'الكلمة أو الاسم'), textPlaceholder: L('e.g. نور', 'مثال: نور'),
    styles: [L('Thuluth', 'ثلث'), L('Kufic', 'كوفي'), L('Diwani', 'ديواني')],
  },
  {
    slug: 'seasonal-card', name: L('Seasonal Card', 'بطاقة المناسبات'), tagline: L('Eid, National Day or wedding cards with your greeting.', 'بطاقات العيد واليوم الوطني والأعراس بتهنئتك الخاصة.'),
    category: 'seasonal', input: 'text', textRequired: true, kind: 'image', cover: img(9), ratio: '4:5',
    textLabel: L('Your greeting', 'تهنئتك'), textPlaceholder: L('e.g. Eid Mubarak from the Al-Harbi family', 'مثال: عيدكم مبارك من عائلة الحربي'),
    styles: [L('Eid', 'العيد'), L('National Day', 'اليوم الوطني'), L('Wedding', 'زفاف'), L('New Year', 'السنة الجديدة')],
  },
  {
    slug: 'pet-hero', name: L('Pet Hero', 'الحيوان البطل'), tagline: L('Your cat or dog as the hero of a movie poster.', 'قطتك أو كلبك بطل ملصق فيلم.'),
    category: 'portrait', input: 'image', kind: 'image', cover: img(13), ratio: '9:16',
    styles: [L('Space captain', 'قائد فضاء'), L('Desert knight', 'فارس الصحراء'), L('Superhero', 'بطل خارق')],
  },
  {
    slug: 'clay-figure', name: L('Clay Figure Me', 'مجسّمي من الصلصال'), tagline: L('A handmade clay figurine of you, on a tiny stage.', 'مجسّم صلصال مصنوع يدوياً لك على مسرح صغير.'),
    category: 'art', input: 'image', kind: 'image', cover: img(5), ratio: '1:1',
    styles: [L('Matte clay', 'صلصال مطفي'), L('Glossy toy', 'لعبة لامعة')],
  },
  {
    slug: 'dune-postcard', name: L('Dune Postcard', 'بطاقة الكثبان'), tagline: L('Place yourself in golden dunes at sunset.', 'ضع نفسك بين كثبان ذهبية وقت الغروب.'),
    category: 'photo', input: 'image', kind: 'image', cover: img(14), ratio: '9:16',
    styles: [L('Sunset', 'غروب'), L('Starry night', 'ليلة مرصّعة بالنجوم'), L('Morning mist', 'ضباب الصباح')],
  },
  {
    slug: 'perfume-splash', name: L('Perfume Splash', 'رذاذ العطر'), tagline: L('Luxury fragrance shots with oud smoke and water splash.', 'لقطات فاخرة للعطور مع دخان العود ورذاذ الماء.'),
    category: 'product', input: 'image', kind: 'image', cover: img(12), ratio: '4:5', tags: ['new'],
    styles: [L('Oud smoke', 'دخان العود'), L('Water splash', 'رذاذ الماء'), L('Rose petals', 'بتلات الورد')],
  },
  {
    slug: 'logo-reveal', name: L('Logo Reveal', 'ظهور الشعار'), tagline: L('A short cinematic intro for your logo.', 'مقدمة سينمائية قصيرة لشعارك.'),
    category: 'video', input: 'image', kind: 'video', cover: vid(1), ratio: '16:9',
    styles: [L('Ember sparks', 'شرارات'), L('Sand storm', 'عاصفة رملية'), L('Gold foil', 'رقائق ذهبية')],
  },
  {
    slug: 'majlis-restyle', name: L('Majlis Restyle', 'تجديد المجلس'), tagline: L('Restyle a room photo in a new interior style.', 'أعد تصميم صورة غرفة بطراز داخلي جديد.'),
    category: 'photo', input: 'image', kind: 'image', cover: img(21), ratio: '16:9',
    styles: [L('Modern majlis', 'مجلس عصري'), L('Najdi heritage', 'تراث نجدي'), L('Minimal', 'بسيط')],
  },
  {
    slug: 'comic-panel', name: L('Comic Panel', 'لوحة قصص مصوّرة'), tagline: L('Turn a photo and a line of dialogue into a comic panel.', 'حوّل صورة وجملة حوار إلى لوحة قصص مصوّرة.'),
    category: 'art', input: 'image+text', kind: 'image', cover: img(25), ratio: '3:2',
    textLabel: L('Speech bubble (optional)', 'فقاعة الكلام (اختياري)'), textPlaceholder: L('e.g. Not today!', 'مثال: ليس اليوم!'),
    styles: [L('Manga', 'مانغا'), L('Classic comic', 'كوميكس كلاسيكي')],
  },
];

export const getApp = (slug: string) => miniApps.find((a) => a.slug === slug);
