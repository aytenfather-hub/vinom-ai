import type { L10n } from '@/lib/types';

/**
 * Presets catalog — generated deterministically (Phase 1 demo data).
 * Preview art is rendered locally by <GenArt seed=…> (no third-party images).
 * Phase 2: `presets` + `preset_categories` tables, managed from /admin/presets.
 */
export type PresetCategory = 'camera' | 'effects' | 'ads' | 'transitions' | 'styles' | 'lighting' | 'social';

export interface PresetDef {
  id: string;
  category: PresetCategory;
  name: L10n;
  description: L10n;
  /** Hidden prompt appended server-side (never shown to users) */
  hiddenPrompt: string;
  kind: 'video' | 'image';
  models: string[];
  seed: string;
  popularity: number;
  isNew: boolean;
  demo: true;
}

export const presetCategories: { id: PresetCategory; name: L10n }[] = [
  { id: 'camera', name: { en: 'Camera moves', ar: 'حركات الكاميرا' } },
  { id: 'effects', name: { en: 'Effects', ar: 'تأثيرات' } },
  { id: 'ads', name: { en: 'Ad styles', ar: 'أنماط إعلانية' } },
  { id: 'transitions', name: { en: 'Transitions', ar: 'انتقالات' } },
  { id: 'styles', name: { en: 'Visual styles', ar: 'أنماط بصرية' } },
  { id: 'lighting', name: { en: 'Lighting', ar: 'إضاءة' } },
  { id: 'social', name: { en: 'Social trends', ar: 'ترندات السوشيال' } },
];

type Base = [en: string, ar: string, den: string, dar: string];
export const presetBases: Record<PresetCategory, Base[]> = {
  camera: [
    ['Dolly In', 'دخول دولي', 'Smooth push toward the subject.', 'اقتراب ناعم نحو الهدف.'],
    ['Dolly Out', 'خروج دولي', 'Pull back to reveal the scene.', 'ابتعاد يكشف المشهد.'],
    ['Crane Up', 'رافعة للأعلى', 'Rise above the action.', 'ارتفاع فوق الحدث.'],
    ['Crane Down', 'رافعة للأسفل', 'Descend into the moment.', 'نزول إلى اللحظة.'],
    ['Orbit', 'دوران', 'Circle around the subject.', 'دوران حول الهدف.'],
    ['FPV Drone', 'درون FPV', 'Fast first-person flight.', 'طيران سريع بمنظور أول.'],
    ['Whip Pan', 'التفاف سريع', 'Snap pan with motion blur.', 'التفاف خاطف مع ضبابية حركة.'],
    ['Handheld', 'كاميرا محمولة', 'Documentary handheld feel.', 'إحساس وثائقي بالكاميرا باليد.'],
    ['Crash Zoom', 'تقريب صادم', 'Sudden dramatic zoom.', 'تقريب مفاجئ ودرامي.'],
    ['Tracking Shot', 'لقطة تتبع', 'Follow the subject in motion.', 'تتبّع الهدف أثناء الحركة.'],
    ['Aerial Reveal', 'كشف جوي', 'High aerial establishing shot.', 'لقطة جوية تأسيسية.'],
    ['Dutch Tilt', 'ميلان هولندي', 'Tilted frame for tension.', 'إطار مائل لإحساس التوتر.'],
  ],
  effects: [
    ['Disintegrate', 'تفتّت', 'Subject breaks into particles.', 'يتفكك الهدف إلى جزيئات.'],
    ['Levitate', 'طفو', 'Objects float weightlessly.', 'الأشياء تطفو بلا وزن.'],
    ['Melt', 'ذوبان', 'Everything melts like wax.', 'كل شيء يذوب كالشمع.'],
    ['Glitch', 'خلل رقمي', 'Digital glitch distortions.', 'تشويش رقمي.'],
    ['Freeze Time', 'تجميد الزمن', 'Time stops mid-action.', 'الزمن يتوقف وسط الحدث.'],
    ['Paint Splash', 'رشة ألوان', 'Bursts of liquid paint.', 'انفجارات ألوان سائلة.'],
    ['Ember Burst', 'انفجار شرارات', 'Sparks and embers swirl.', 'شرارات وجمر تدور.'],
    ['Inflate', 'انتفاخ', 'Subject inflates like a balloon.', 'الهدف ينتفخ كالبالون.'],
    ['Liquid Metal', 'معدن سائل', 'Chrome liquid morph.', 'تحوّل معدني سائل.'],
    ['Shatter', 'تحطّم', 'Glass-like shatter.', 'تحطم مثل الزجاج.'],
    ['Sandstorm', 'عاصفة رملية', 'Desert sand engulfs the frame.', 'رمال الصحراء تغمر الإطار.'],
  ],
  ads: [
    ['Product Spin', 'دوران المنتج', '360° hero spin on a pedestal.', 'دوران 360° على منصة.'],
    ['Unboxing', 'فتح العلبة', 'Satisfying reveal from the box.', 'كشف ممتع من العلبة.'],
    ['UGC Talking', 'محتوى مستخدم', 'Creator talks to camera.', 'صانع محتوى يتحدث للكاميرا.'],
    ['Before / After', 'قبل وبعد', 'Split reveal transformation.', 'كشف التحوّل بتقسيم الشاشة.'],
    ['Splash Shot', 'لقطة رذاذ', 'Liquid splash product hero.', 'لقطة منتج مع رذاذ سائل.'],
    ['Lifestyle', 'نمط حياة', 'Product in everyday life.', 'المنتج في الحياة اليومية.'],
    ['Flat Lay', 'من الأعلى', 'Top-down styled arrangement.', 'ترتيب أنيق من الأعلى.'],
    ['Feature Callouts', 'إبراز المزايا', 'Animated labels on features.', 'عناوين متحركة على المزايا.'],
  ],
  transitions: [
    ['Morph Cut', 'قطع تحويلي', 'One shape becomes the next.', 'شكل يتحول إلى التالي.'],
    ['Light Leak', 'تسرّب ضوء', 'Warm film light leak.', 'تسرب ضوء دافئ كالأفلام.'],
    ['Zoom Through', 'عبور بالتقريب', 'Zoom through an object.', 'عبور عبر جسم بالتقريب.'],
    ['Spin Wipe', 'مسح دوّار', 'Spinning wipe between shots.', 'مسح دوّار بين اللقطات.'],
    ['Ink Bleed', 'انتشار الحبر', 'Ink spreads to the next scene.', 'الحبر ينتشر للمشهد التالي.'],
    ['Portal', 'بوابة', 'Step through a portal.', 'العبور من بوابة.'],
  ],
  styles: [
    ['Cinematic', 'سينمائي', 'Anamorphic film look.', 'مظهر سينمائي عريض.'],
    ['Anime', 'أنمي', 'Japanese animation style.', 'أسلوب الرسوم اليابانية.'],
    ['Claymation', 'صلصال', 'Stop-motion clay figures.', 'دمى صلصال متحركة.'],
    ['Noir', 'نوار', 'High-contrast black and white.', 'أبيض وأسود عالي التباين.'],
    ['Vaporwave', 'فيبرويف', 'Retro neon nostalgia.', 'حنين نيون قديم.'],
    ['Watercolor', 'ألوان مائية', 'Soft painted washes.', 'لمسات ألوان مائية ناعمة.'],
    ['Low Poly', 'مضلعات', 'Faceted 3D geometry.', 'هندسة ثلاثية الأبعاد مضلعة.'],
    ['Miniature', 'مجسّم مصغّر', 'Tilt-shift toy world.', 'عالم ألعاب مصغّر.'],
    ['Comic Ink', 'حبر كوميكس', 'Bold comic linework.', 'خطوط كوميكس جريئة.'],
    ['Desert Gold', 'ذهب الصحراء', 'Golden-hour dunes palette.', 'ألوان كثبان الساعة الذهبية.'],
  ],
  lighting: [
    ['Golden Hour', 'الساعة الذهبية', 'Warm low sun.', 'شمس دافئة منخفضة.'],
    ['Neon Night', 'ليل نيون', 'City neon reflections.', 'انعكاسات نيون المدينة.'],
    ['Studio Softbox', 'استوديو ناعم', 'Clean commercial light.', 'إضاءة تجارية نظيفة.'],
    ['Rim Light', 'إضاءة حافة', 'Glowing outline separation.', 'حافة مضيئة تفصل الهدف.'],
    ['Candlelight', 'ضوء الشموع', 'Intimate flicker.', 'وميض دافئ وقريب.'],
    ['Moonlight', 'ضوء القمر', 'Cool night ambience.', 'أجواء ليلية باردة.'],
  ],
  social: [
    ['Outfit Switch', 'تبديل الإطلالة', 'Snap to a new outfit.', 'تبديل الإطلالة بلقطة.'],
    ['Hug Me', 'عناق', 'Two people hug warmly.', 'شخصان يتعانقان بدفء.'],
    ['Dance Loop', 'رقصة متكررة', 'Viral dance loop.', 'رقصة متكررة رائجة.'],
    ['Face Punch', 'لكمة كرتونية', 'Cartoon impact gag.', 'مشهد ارتطام كرتوني.'],
    ['Age Travel', 'سفر عبر العمر', 'Age from young to old.', 'التقدّم من الصغر إلى الكبر.'],
    ['Pet Talk', 'حيوان يتكلم', 'Your pet speaks.', 'حيوانك الأليف يتكلم.'],
  ],
};

export const presetVariants: [en: string, ar: string][] = [
  ['', ''],
  ['Slow', 'بطيء'],
  ['Fast', 'سريع'],
  ['Dramatic', 'درامي'],
  ['Dreamy', 'حالم'],
  ['Epic', 'ملحمي'],
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const presets: PresetDef[] = (() => {
  const out: PresetDef[] = [];
  for (const cat of Object.keys(presetBases) as PresetCategory[]) {
    for (const [en, ar, den, dar] of presetBases[cat]) {
      for (const [ven, var_] of presetVariants) {
        const id = `${cat}-${en}-${ven || 'base'}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const h = hash(id);
        out.push({
          id,
          category: cat,
          name: { en: ven ? `${en} · ${ven}` : en, ar: var_ ? `${ar} · ${var_}` : ar },
          description: { en: den, ar: dar },
          hiddenPrompt: `${en.toLowerCase()}${ven ? `, ${ven.toLowerCase()}` : ''}, high quality, coherent motion`,
          kind: cat === 'styles' || cat === 'lighting' ? (h % 2 ? 'image' : 'video') : 'video',
          models: cat === 'camera' ? ['seedance-1-lite', 'kling-2-5-turbo', 'seedance-1-pro'] : ['seedance-1-lite', 'hailuo-02', 'seedance-1-pro', 'kling-2-5-turbo'],
          seed: id,
          popularity: (h % 9000) + 100,
          isNew: h % 11 === 0,
          demo: true,
        });
      }
    }
  }
  return out;
})();

export const getPreset = (id: string) => presets.find((p) => p.id === id);
