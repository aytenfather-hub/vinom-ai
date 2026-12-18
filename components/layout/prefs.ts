'use client';
/** Client-side preference setters (cookie + <html> attributes). Server reads the cookies on next request. */
const setCookie = (k: string, v: string) => { document.cookie = `${k}=${v}; path=/; max-age=31536000; samesite=lax`; };

export function applyTheme(pref: 'dark' | 'light' | 'system') {
  setCookie('vinom_theme', pref);
  const d = document.documentElement;
  d.dataset.themePref = pref;
  d.dataset.theme = pref === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : pref;
}
export function applyReduceMotion(on: boolean) {
  setCookie('vinom_rm', on ? '1' : '0');
  if (on) document.documentElement.dataset.reduceMotion = 'true';
  else delete document.documentElement.dataset.reduceMotion;
}
export const currentThemePref = (): 'dark' | 'light' | 'system' => (document.documentElement.dataset.themePref as 'dark' | 'light' | 'system') || 'dark';
