import { Alexandria, IBM_Plex_Sans_Arabic, Inter, JetBrains_Mono, Unbounded } from 'next/font/google';

// No font preloads: text paints immediately with the size-matched fallback (display: swap), which keeps
// LCP off the font download on slow mobile networks. Brand fonts swap in a moment later.

export const unbounded = Unbounded({ subsets: ['latin'], weight: ['700', '800'], variable: '--font-unbounded', display: 'swap', preload: false });
export const alexandria = Alexandria({ subsets: ['arabic', 'latin'], weight: ['700', '800'], variable: '--font-alexandria', display: 'swap', preload: false });
export const inter = Inter({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-inter', display: 'swap', preload: false });
export const plexArabic = IBM_Plex_Sans_Arabic({ subsets: ['arabic'], weight: ['400', '500', '600', '700'], variable: '--font-plex-arabic', display: 'swap', preload: false });
export const jetbrains = JetBrains_Mono({ subsets: ['latin'], weight: ['600'], variable: '--font-jetbrains', display: 'swap', preload: false });

export const fontVars = [unbounded, alexandria, inter, plexArabic, jetbrains].map((f) => f.variable).join(' ');
