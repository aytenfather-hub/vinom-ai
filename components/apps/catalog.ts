import type { L10n } from '@/lib/types';
import { sampleImages, sampleVideos } from '@/lib/samples';

/**
 * Mini-apps (one-click effects). Every run goes through POST /api/generations with
 * tool 'apps.run' and params { app: slug, outputs } — the server prices it (config/pricing.ts).
 */
export const appCategories = ['trend', 'effects', 'seasonal', 'product', 'portrait', 'art', 'photo', 'video'] as const;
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
  /** cover: a real result of our models (sample path, mapped to its real file); none → a designed cover (`art`) */
  cover?: string;
  /** designed cover for templates with no fitting real result yet (never a made-up «example») */
  art?: AppArt;
  /** a template that is its own page (e.g. the product-ad flow) */
  link?: string;
  /** global templates added 2026-12-25: shown only while switch `apps.global_templates` is on */
  v2?: boolean;
  ratio: string;
  styles: L10n[];
  tags?: ('new' | 'popular')[];
}

export type AppArt = 'earth' | 'box' | 'film' | 'bullet' | 'zoom' | 'rotate' | 'boom' | 'inflate' | 'anime' | 'tree' | 'fireworks' | 'heart' | 'pumpkin' | 'dragon' | 'sketch' | 'photo' | 'clay' | 'logo' | 'comic' | 'talk';

const img = (i: number) => sampleImages[i - 1].file;
const vid = (i: number) => sampleVideos[i - 1].poster;
const L = (en: string, ar: string): L10n => ({ en, ar });

export const miniApps: MiniApp[] = [
  {
    slug: 'ramadan-lantern', name: L('Ramadan Lantern Glow', 'وهج فانوس رمضان'), tagline: L('Bathe any photo in warm fanoos light and crescent bokeh.', 'أضف لصورتك ضوء الفانوس الدافئ وهلالاً في الخلفية.'),
    category: 'seasonal', input: 'image', kind: 'image', cover: img(5), ratio: '1:1', tags: ['popular'],
    styles: [L('Golden fanoos', 'فانوس ذهبي'), L('Night souk', 'سوق ليلي'), L('Crescent sky', 'سماء الهلال')],
  },
  {
    slug: 'product-shot', name: L('Product on Podium', 'منتج على منصة'), tagline: L('Studio product photos on marble, sand or velvet — from one picture.', 'صور منتجات احترافية على رخام أو رمل أو مخمل من صورة واحدة.'),
    category: 'product', input: 'image', kind: 'image', cover: img(22), ratio: '1:1', tags: ['popular'],
    styles: [L('Marble', 'رخام'), L('Sand dune', 'كثيب رملي'), L('Velvet', 'مخمل'), L('Water ripple', 'تموّج الماء')],
  },
  {
    slug: 'headshot', name: L('Headshot Booth', 'كشك الصور الشخصية'), tagline: L('Professional headshots from a casual selfie.', 'صور شخصية احترافية من سيلفي عادي.'),
    category: 'portrait', input: 'image', kind: 'image', cover: img(9), ratio: '4:5', tags: ['popular'],
    styles: [L('Studio grey', 'استوديو رمادي'), L('Office bokeh', 'مكتب بخلفية ضبابية'), L('Golden outdoor', 'خارجي ذهبي')],
  },
  {
    slug: 'sketch-render', name: L('Sketch to Render', 'من رسم إلى تصميم'), tagline: L('Turn a rough sketch into a finished render.', 'حوّل رسمة سريعة إلى تصميم نهائي.'),
    category: 'art', input: 'image+text', kind: 'image', art: 'sketch', ratio: '1:1', tags: ['new'],
    textLabel: L('What is it? (optional)', 'ما هذا؟ (اختياري)'), textPlaceholder: L('e.g. a modern villa with a courtyard', 'مثال: فيلا حديثة بفناء داخلي'),
    styles: [L('Photoreal', 'واقعي'), L('Clay model', 'مجسّم طيني'), L('Watercolour', 'ألوان مائية')],
  },
  {
    slug: 'photo-revive', name: L('Old Photo Revive', 'إحياء الصور القديمة'), tagline: L('Repair scratches, sharpen faces and add natural colour.', 'أصلح الخدوش، وضّح الوجوه وأضف ألواناً طبيعية.'),
    category: 'photo', input: 'image', kind: 'image', art: 'photo', ratio: '9:16',
    styles: [L('Restore + colour', 'ترميم وتلوين'), L('Restore only', 'ترميم فقط')],
  },
  {
    slug: 'talking-portrait', name: L('Talking Portrait', 'صورة ناطقة'), tagline: L('Make a portrait speak your line, with natural lip sync.', 'اجعل الصورة تنطق جملتك بمزامنة شفاه طبيعية.'),
    category: 'video', input: 'image+text', textRequired: true, kind: 'video', art: 'talk', ratio: '9:16', tags: ['new'],
    textLabel: L('What should they say?', 'ماذا تقول الصورة؟'), textPlaceholder: L('e.g. Welcome to our new store!', 'مثال: أهلاً بكم في متجرنا الجديد!'),
    styles: [L('Warm', 'دافئ'), L('Excited', 'متحمّس'), L('Calm', 'هادئ')],
  },
  {
    slug: 'neon-calligraphy', name: L('Neon Calligraphy', 'خط عربي بالنيون'), tagline: L('Your word as glowing calligraphy on a night wall.', 'كلمتك بخط عربي مضيء على جدار ليلي.'),
    category: 'art', input: 'text', textRequired: true, kind: 'image', cover: img(12), ratio: '1:1', tags: ['popular'],
    textLabel: L('Word or name', 'الكلمة أو الاسم'), textPlaceholder: L('e.g. نور', 'مثال: نور'),
    styles: [L('Thuluth', 'ثلث'), L('Kufic', 'كوفي'), L('Diwani', 'ديواني')],
  },
  {
    slug: 'seasonal-card', name: L('Seasonal Card', 'بطاقة المناسبات'), tagline: L('Eid, National Day or wedding cards with your greeting.', 'بطاقات العيد واليوم الوطني والأعراس بتهنئتك الخاصة.'),
    category: 'seasonal', input: 'text', textRequired: true, kind: 'image', cover: img(26), ratio: '4:5',
    textLabel: L('Your greeting', 'تهنئتك'), textPlaceholder: L('e.g. Eid Mubarak from the Al-Harbi family', 'مثال: عيدكم مبارك من عائلة الحربي'),
    styles: [L('Eid', 'العيد'), L('National Day', 'اليوم الوطني'), L('Wedding', 'زفاف'), L('New Year', 'السنة الجديدة')],
  },
  {
    slug: 'pet-hero', name: L('Pet Hero', 'الحيوان البطل'), tagline: L('Your cat or dog as the hero of a movie poster.', 'قطتك أو كلبك بطل ملصق فيلم.'),
    category: 'portrait', input: 'image', kind: 'image', cover: img(3), ratio: '9:16',
    styles: [L('Space captain', 'قائد فضاء'), L('Desert knight', 'فارس الصحراء'), L('Superhero', 'بطل خارق')],
  },
  {
    slug: 'clay-figure', name: L('Clay Figure Me', 'مجسّمي من الصلصال'), tagline: L('A handmade clay figurine of you, on a tiny stage.', 'مجسّم صلصال مصنوع يدوياً لك على مسرح صغير.'),
    category: 'art', input: 'image', kind: 'image', art: 'clay', ratio: '1:1',
    styles: [L('Matte clay', 'صلصال مطفي'), L('Glossy toy', 'لعبة لامعة')],
  },
  {
    slug: 'dune-postcard', name: L('Dune Postcard', 'بطاقة الكثبان'), tagline: L('Place yourself in golden dunes at sunset.', 'ضع نفسك بين كثبان ذهبية وقت الغروب.'),
    category: 'photo', input: 'image', kind: 'image', cover: img(4), ratio: '9:16',
    styles: [L('Sunset', 'غروب'), L('Starry night', 'ليلة مرصّعة بالنجوم'), L('Morning mist', 'ضباب الصباح')],
  },
  {
    slug: 'perfume-splash', name: L('Perfume Splash', 'رذاذ العطر'), tagline: L('Luxury fragrance shots with oud smoke and water splash.', 'لقطات فاخرة للعطور مع دخان العود ورذاذ الماء.'),
    category: 'product', input: 'image', kind: 'image', cover: img(7), ratio: '4:5', tags: ['new'],
    styles: [L('Oud smoke', 'دخان العود'), L('Water splash', 'رذاذ الماء'), L('Rose petals', 'بتلات الورد')],
  },
  {
    slug: 'logo-reveal', name: L('Logo Reveal', 'ظهور الشعار'), tagline: L('A short cinematic intro for your logo.', 'مقدمة سينمائية قصيرة لشعارك.'),
    category: 'video', input: 'image', kind: 'video', art: 'logo', ratio: '16:9',
    styles: [L('Ember sparks', 'شرارات'), L('Sand storm', 'عاصفة رملية'), L('Gold foil', 'رقائق ذهبية')],
  },
  {
    slug: 'majlis-restyle', name: L('Majlis Restyle', 'تجديد المجلس'), tagline: L('Restyle a room photo in a new interior style.', 'أعد تصميم صورة غرفة بطراز داخلي جديد.'),
    category: 'photo', input: 'image', kind: 'image', cover: img(17), ratio: '16:9',
    styles: [L('Modern majlis', 'مجلس عصري'), L('Najdi heritage', 'تراث نجدي'), L('Minimal', 'بسيط')],
  },
  {
    slug: 'comic-panel', name: L('Comic Panel', 'لوحة قصص مصوّرة'), tagline: L('Turn a photo and a line of dialogue into a comic panel.', 'حوّل صورة وجملة حوار إلى لوحة قصص مصوّرة.'),
    category: 'art', input: 'image+text', kind: 'image', art: 'comic', ratio: '3:2',
    textLabel: L('Speech bubble (optional)', 'فقاعة الكلام (اختياري)'), textPlaceholder: L('e.g. Not today!', 'مثال: ليس اليوم!'),
    styles: [L('Manga', 'مانغا'), L('Classic comic', 'كوميكس كلاسيكي')],
  },
  // ── global templates (night 2026-12-25), behind `apps.global_templates` ──
  {
    slug: 'earth-zoom', v2: true, name: L('Earth Zoom Out', 'زووم من الأرض'), tagline: L('From your photo, the camera flies up and out to space until the whole Earth fits the frame.', 'من صورتك، الكاميرا تطلع لفوق لحد ما الأرض كلها تبان من الفضاء.'),
    category: 'trend', input: 'image', kind: 'video', art: 'earth', ratio: '9:16', tags: ['new', 'popular'],
    styles: [L('Straight up', 'طلوع مستقيم'), L('Spiral out', 'لفّة للفضاء'), L('Night side', 'الأرض بالليل')],
  },
  {
    slug: 'action-figure', v2: true, name: L('Action Figure in a Box', 'مجسّم في علبة'), tagline: L('You as a collectible action figure in its toy box, with your own accessories.', 'إنت كمجسّم أكشن داخل علبة ألعاب، ومعاك إكسسواراتك.'),
    category: 'trend', input: 'image+text', kind: 'image', art: 'box', ratio: '4:5', tags: ['new', 'popular'],
    textLabel: L('Accessories (optional)', 'الإكسسوارات (اختياري)'), textPlaceholder: L('e.g. laptop, coffee cup, headphones', 'مثال: لابتوب، كوب قهوة، سماعات'),
    styles: [L('Classic blister box', 'علبة كلاسيكية'), L('Retro 80s', 'ريترو الثمانينات'), L('Premium collector', 'نسخة المقتنين')],
  },
  {
    slug: 'photo-alive', v2: true, name: L('Old Photo Comes Alive', 'صورة قديمة تتحرك'), tagline: L('Bring an old family photo to life: gentle smiles, blinks and natural movement.', 'رجّع الحياة لصورة عائلية قديمة: ابتسامة ورمشة وحركة طبيعية.'),
    category: 'trend', input: 'image', kind: 'video', art: 'film', ratio: '9:16', tags: ['new'],
    styles: [L('Gentle smile', 'ابتسامة هادئة'), L('Wave hello', 'تلويحة سلام'), L('Look around', 'التفاتة خفيفة')],
  },
  {
    slug: 'product-ad-photo', v2: true, link: '/app/apps/product-ad', name: L('Product Ad from a Photo', 'إعلان منتج من صورة'), tagline: L('One product photo in, a ready ad out: scenes, text and music.', 'صورة منتج واحدة، وتطلع بإعلان جاهز: مشاهد وكتابة وموسيقى.'),
    category: 'product', input: 'image', kind: 'video', cover: vid(7), ratio: '9:16', tags: ['new'],
    styles: [L('Ad', 'إعلان')],
  },
  {
    slug: 'ugc-ad', v2: true, name: L('Talking UGC Ad', 'إعلان UGC ناطق'), tagline: L('A person from your photo talks to camera about your product, like a creator review.', 'شخص من صورتك يتكلم للكاميرا عن منتجك، زي مراجعة صانع محتوى.'),
    category: 'trend', input: 'image+text', textRequired: true, kind: 'video', cover: img(15), ratio: '9:16', tags: ['new'],
    textLabel: L('What do they say about the product?', 'يقول شنو عن المنتج؟'), textPlaceholder: L('e.g. I use this serum every morning and my skin loves it!', 'مثال: أستخدم السيروم ده كل صباح وبشرتي بقت أحلى!'),
    styles: [L('Excited review', 'مراجعة متحمسة'), L('Honest chat', 'كلام صريح'), L('Quick tip', 'نصيحة سريعة')],
  },
  {
    slug: 'outfit-try-on', v2: true, name: L('Outfit Try-On', 'جرّب اللبس'), tagline: L('See yourself in any outfit: describe it, keep your face and pose.', 'شوف نفسك بأي لبس: وصّفه، ووجهك ووقفتك زي ما هي.'),
    category: 'portrait', input: 'image+text', textRequired: true, kind: 'image', cover: img(9), ratio: '4:5', tags: ['new'],
    textLabel: L('The outfit', 'اللبس'), textPlaceholder: L('e.g. a navy linen suit with white sneakers', 'مثال: بدلة كتان كحلية وجزمة رياضية بيضاء'),
    styles: [L('Studio', 'استوديو'), L('Street', 'شارع'), L('Same background', 'نفس الخلفية')],
  },
  {
    slug: 'rotate-360', v2: true, name: L('360° Rotation', 'لفّة 360°'), tagline: L('The camera circles all the way around your subject or product.', 'الكاميرا تلف لفّة كاملة حول الشخص أو المنتج.'),
    category: 'trend', input: 'image', kind: 'video', art: 'rotate', ratio: '9:16', tags: ['new'],
    styles: [L('Product turntable', 'منصة دوّارة للمنتج'), L('Person orbit', 'لفّة حول الشخص')],
  },
  {
    slug: 'bullet-time', v2: true, name: L('Bullet Time', 'بوليت تايم'), tagline: L('Time freezes mid-action while the camera sweeps around it.', 'الوقت يقيف في نص الحركة والكاميرا تلف حواليه.'),
    category: 'trend', input: 'image', kind: 'video', art: 'bullet', ratio: '16:9', tags: ['new'],
    styles: [L('Frozen moment', 'لحظة متجمدة'), L('Slow sweep', 'لفّة بطيئة')],
  },
  {
    slug: 'crash-zoom', v2: true, name: L('Crash Zoom', 'كراش زووم'), tagline: L('A fast, punchy zoom straight into your subject.', 'زووم سريع وقوي لحد الشخص مباشرة.'),
    category: 'trend', input: 'image', kind: 'video', art: 'zoom', ratio: '9:16', tags: ['new'],
    styles: [L('Zoom in', 'زووم لجوة'), L('Zoom out', 'زووم لبرا')],
  },
  {
    slug: 'fx-explosion', v2: true, name: L('Explosion', 'انفجار'), tagline: L('A cinematic explosion bursts behind your subject; they stay perfectly calm.', 'انفجار سينمائي ورا الشخص، وهو هادي تماماً.'),
    category: 'effects', input: 'image', kind: 'video', art: 'boom', ratio: '9:16', tags: ['new'],
    styles: [L('Action movie', 'فيلم أكشن'), L('Colour powder', 'بودرة ألوان')],
  },
  {
    slug: 'fx-inflate', v2: true, name: L('Inflate', 'نفخ'), tagline: L('Your subject puffs up like a balloon and floats away.', 'الشي اللي في صورتك ينتفخ زي البالونة ويطير.'),
    category: 'effects', input: 'image', kind: 'video', art: 'inflate', ratio: '9:16', tags: ['new'],
    styles: [L('Balloon', 'بالونة'), L('Squishy toy', 'لعبة طرية')],
  },
  {
    slug: 'fx-anime', v2: true, name: L('Anime Transform', 'تحوّل أنمي'), tagline: L('The real photo turns into a moving anime scene.', 'الصورة الحقيقية تتحوّل لمشهد أنمي متحرك.'),
    category: 'effects', input: 'image', kind: 'video', art: 'anime', ratio: '9:16', tags: ['new'],
    styles: [L('Studio anime film', 'فيلم أنمي'), L('Shonen action', 'أكشن شونين')],
  },
  {
    slug: 'season-christmas', v2: true, name: L('Christmas', 'الكريسماس'), tagline: L('Your photo in a warm Christmas scene.', 'صورتك في جو كريسماس دافئ.'),
    category: 'seasonal', input: 'image', kind: 'image', art: 'tree', ratio: '4:5', tags: ['new'],
    styles: [L('Cozy living room', 'صالة دافئة'), L('Snowy street', 'شارع ثلجي'), L('Christmas market', 'سوق الكريسماس')],
  },
  {
    slug: 'season-new-year', v2: true, name: L('New Year', 'رأس السنة'), tagline: L('Fireworks and city lights to welcome the new year.', 'ألعاب نارية وأضواء المدينة لاستقبال السنة الجديدة.'),
    category: 'seasonal', input: 'image', kind: 'image', cover: img(23), ratio: '4:5', tags: ['new'],
    styles: [L('Fireworks skyline', 'ألعاب نارية'), L('Gold confetti', 'قصاصات ذهبية'), L('Countdown party', 'حفلة العد التنازلي')],
  },
  {
    slug: 'season-eid', v2: true, name: L('Eid', 'العيد'), tagline: L('Your photo with festive Eid lights, lanterns and a crescent sky.', 'صورتك مع أنوار العيد والفوانيس وسماء الهلال.'),
    category: 'seasonal', input: 'image', kind: 'image', cover: vid(8), ratio: '4:5', tags: ['new'],
    styles: [L('Mosque at dusk', 'مسجد وقت المغرب'), L('Family gathering', 'لمّة العيلة'), L('Festive lights', 'أنوار العيد')],
  },
  {
    slug: 'season-valentines', v2: true, name: L("Valentine's Day", 'عيد الحب'), tagline: L('Soft roses, candlelight and a romantic glow.', 'ورد وشموع وإضاءة رومانسية.'),
    category: 'seasonal', input: 'image', kind: 'image', art: 'heart', ratio: '4:5', tags: ['new'],
    styles: [L('Roses and candles', 'ورد وشموع'), L('Pink dream', 'حلم وردي'), L('Dinner for two', 'عشاء لاتنين')],
  },
  {
    slug: 'season-halloween', v2: true, name: L('Halloween', 'الهالوين'), tagline: L('Pumpkins, moonlight and a friendly spooky mood.', 'قرع وضوء قمر وجو مخيف لطيف.'),
    category: 'seasonal', input: 'image', kind: 'image', art: 'pumpkin', ratio: '4:5', tags: ['new'],
    styles: [L('Pumpkin patch', 'حقل القرع'), L('Haunted house', 'بيت مسكون'), L('Costume party', 'حفلة تنكرية')],
  },
  {
    slug: 'season-lunar-new-year', v2: true, name: L('Chinese New Year', 'رأس السنة الصينية'), tagline: L('Red lanterns, gold and a dancing dragon.', 'فوانيس حمراء وذهب وتنين راقص.'),
    category: 'seasonal', input: 'image', kind: 'image', art: 'dragon', ratio: '4:5', tags: ['new'],
    styles: [L('Red lanterns', 'فوانيس حمراء'), L('Dragon dance', 'رقصة التنين'), L('Gold and red', 'ذهبي وأحمر')],
  },
];

export const getApp = (slug: string) => miniApps.find((a) => a.slug === slug);

/** the store's list: the global templates only while their switch is on */
export const visibleApps = (templatesOn: boolean) => miniApps.filter((a) => !a.v2 || templatesOn);
