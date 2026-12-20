/**
 * Marketing studio (URL → ad, ad editor): how each ad type is filmed. The provider prompt is written here on
 * the server, in English, from the user's brief; the model, length and price are the server's too.
 */
export const AD_MODEL = 'seedance-1-lite';
export const AD_DURATIONS = [5, 10] as const;

const STYLE: Record<string, string> = {
  'tv-spot': 'A polished TV commercial: smooth dolly and crane moves, premium studio lighting, the product as the hero.',
  ugc: 'Authentic user-generated style: handheld smartphone footage, natural window light, a real person casually showing the product.',
  unboxing: 'An unboxing video: hands open the package and reveal the product, top-down and close-up shots, soft daylight.',
  'hyper-motion': 'Hyper-motion product ad: fast dynamic camera moves, speed ramps, macro close-ups, energetic rhythm, dramatic light.',
  commercial: 'A clean product commercial: slow orbit around the product, glossy reflections, elegant studio set.',
};

/** Seedance Lite has no 4:5; the nearest portrait frame it makes is 3:4. */
export const adAspect = (ar: string) => (ar === '4:5' ? '3:4' : ar);

export function adProviderPrompt(adType: string, brief: string): string {
  const text = brief.replace(/\s+/g, ' ').trim().slice(0, 900);
  return [
    STYLE[adType] ?? STYLE.commercial,
    text ? `Brief: ${text}` : '',
    'Keep the product exactly as in the image: same shape, colors, label and logo. No on-screen text, no subtitles, no watermarks.',
  ].filter(Boolean).join(' ');
}
