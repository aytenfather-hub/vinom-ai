/**
 * The words of the "page did not finish loading" screen (lib/chunk-guard.ts). Plain .mjs so the font builder
 * (scripts/build-guard-fonts.mjs) reads the same text: after changing it, run that script so the fonts hold every letter.
 */
export const GUARD_COPY = {
  ar: {
    title: 'في تحديث جديد للموقع',
    body: 'اضغط «أعد التحميل» عشان تشوف آخر نسخة.',
    button: 'أعد التحميل',
    contact: 'المشكلة اتكررت؟ تواصل معانا',
  },
  en: {
    title: 'There’s a new version of the site',
    body: 'Press Reload to see the latest version.',
    button: 'Reload',
    contact: 'Still seeing this? Contact us',
  },
};
