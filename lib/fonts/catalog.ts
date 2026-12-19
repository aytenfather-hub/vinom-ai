/**
 * Font library (flag `fonts.library`): open-licence (SIL OFL) families, served from our own /fonts folder
 * (never from a third-party CDN at runtime). `file` is the woff2 we host; `weights` are the ones we ship.
 */
export type FontScript = 'arabic' | 'latin';
export type FontCategory = 'sans' | 'serif' | 'display' | 'handwriting';
export interface FontDef { id: string; family: string; script: FontScript; category: FontCategory; weights: number[]; sample: string }

const AR = 'خلّي فكرتك تتحرك ✦ ١٢٣';
const EN = 'Make your idea move ✦ 123';

export const fonts: FontDef[] = [
  { id: 'cairo', family: 'Cairo', script: 'arabic', category: 'sans', weights: [400, 700], sample: AR },
  { id: 'tajawal', family: 'Tajawal', script: 'arabic', category: 'sans', weights: [400, 700], sample: AR },
  { id: 'almarai', family: 'Almarai', script: 'arabic', category: 'sans', weights: [400, 700], sample: AR },
  { id: 'ibm-plex-sans-arabic', family: 'IBM Plex Sans Arabic', script: 'arabic', category: 'sans', weights: [400, 700], sample: AR },
  { id: 'readex-pro', family: 'Readex Pro', script: 'arabic', category: 'sans', weights: [400, 700], sample: AR },
  { id: 'alexandria', family: 'Alexandria', script: 'arabic', category: 'sans', weights: [400, 700], sample: AR },
  { id: 'noto-kufi-arabic', family: 'Noto Kufi Arabic', script: 'arabic', category: 'sans', weights: [400, 700], sample: AR },
  { id: 'reem-kufi', family: 'Reem Kufi', script: 'arabic', category: 'display', weights: [400, 700], sample: AR },
  { id: 'el-messiri', family: 'El Messiri', script: 'arabic', category: 'display', weights: [400, 700], sample: AR },
  { id: 'changa', family: 'Changa', script: 'arabic', category: 'display', weights: [400, 700], sample: AR },
  { id: 'lalezar', family: 'Lalezar', script: 'arabic', category: 'display', weights: [400], sample: AR },
  { id: 'rakkas', family: 'Rakkas', script: 'arabic', category: 'display', weights: [400], sample: AR },
  { id: 'amiri', family: 'Amiri', script: 'arabic', category: 'serif', weights: [400, 700], sample: AR },
  { id: 'aref-ruqaa', family: 'Aref Ruqaa', script: 'arabic', category: 'handwriting', weights: [400, 700], sample: AR },
  { id: 'marhey', family: 'Marhey', script: 'arabic', category: 'display', weights: [400, 700], sample: AR },
  { id: 'lemonada', family: 'Lemonada', script: 'arabic', category: 'display', weights: [400, 700], sample: AR },
  { id: 'inter', family: 'Inter', script: 'latin', category: 'sans', weights: [400, 700], sample: EN },
  { id: 'poppins', family: 'Poppins', script: 'latin', category: 'sans', weights: [400, 700], sample: EN },
  { id: 'montserrat', family: 'Montserrat', script: 'latin', category: 'sans', weights: [400, 700], sample: EN },
  { id: 'space-grotesk', family: 'Space Grotesk', script: 'latin', category: 'sans', weights: [400, 700], sample: EN },
  { id: 'playfair-display', family: 'Playfair Display', script: 'latin', category: 'serif', weights: [400, 700], sample: EN },
  { id: 'dm-serif-display', family: 'DM Serif Display', script: 'latin', category: 'serif', weights: [400], sample: EN },
  { id: 'bebas-neue', family: 'Bebas Neue', script: 'latin', category: 'display', weights: [400], sample: EN },
  { id: 'archivo', family: 'Archivo', script: 'latin', category: 'sans', weights: [400, 700], sample: EN },
];

/** Tested Arabic + English pairs (heading / body) that share proportions and tone. */
export const fontPairs: { id: string; heading: string; body: string; mood: { ar: string; en: string } }[] = [
  { id: 'modern', heading: 'alexandria', body: 'inter', mood: { ar: 'عصري ونظيف', en: 'Modern and clean' } },
  { id: 'friendly', heading: 'tajawal', body: 'poppins', mood: { ar: 'ودود وبسيط', en: 'Friendly and simple' } },
  { id: 'tech', heading: 'readex-pro', body: 'space-grotesk', mood: { ar: 'تقني', en: 'Tech' } },
  { id: 'luxury', heading: 'el-messiri', body: 'playfair-display', mood: { ar: 'فخم', en: 'Luxury' } },
  { id: 'classic', heading: 'amiri', body: 'dm-serif-display', mood: { ar: 'كلاسيكي', en: 'Classic' } },
  { id: 'bold', heading: 'lalezar', body: 'bebas-neue', mood: { ar: 'جريء للإعلانات', en: 'Bold for ads' } },
  { id: 'corporate', heading: 'ibm-plex-sans-arabic', body: 'archivo', mood: { ar: 'رسمي للشركات', en: 'Corporate' } },
  { id: 'playful', heading: 'lemonada', body: 'montserrat', mood: { ar: 'مرح', en: 'Playful' } },
];

export const fontIds = fonts.map((f) => f.id);
export const getFont = (id: string | null | undefined) => fonts.find((f) => f.id === id);
/** our own copy (see scripts/fetch-fonts.mjs): /fonts/<id>-<weight>.woff2 */
export const fontFile = (id: string, weight: number) => `/fonts/${id}-${weight}.woff2`;
