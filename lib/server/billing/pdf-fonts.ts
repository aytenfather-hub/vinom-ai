/**
 * Fonts for billing PDFs. Full TTFs (not the woff2 web subsets) so one face covers Arabic + Latin + digits
 * and fontkit can shape Arabic (init/medi/fina joining, mark positioning) from the font's own GSUB/GPOS.
 *
 *  - Inter (English column)             — SIL OFL 1.1, assets/fonts/Inter-OFL.txt
 *  - IBM Plex Sans Arabic (Arabic text) — SIL OFL 1.1, assets/fonts/IBMPlexSansArabic-OFL.txt
 *
 * Files are read once per process from <cwd>/assets/fonts (the project root under `next start`).
 */
import fs from 'node:fs';
import path from 'node:path';

export type FontWeight = 400 | 500 | 600;
export type FontFace = 'inter' | 'plex';

const FILES: Record<FontFace, Record<FontWeight, string>> = {
  inter: { 400: 'Inter_400Regular.ttf', 500: 'Inter_500Medium.ttf', 600: 'Inter_600SemiBold.ttf' },
  plex: {
    400: 'IBMPlexSansArabic_400Regular.ttf',
    500: 'IBMPlexSansArabic_500Medium.ttf',
    600: 'IBMPlexSansArabic_600SemiBold.ttf',
  },
};

export const fontsDir = (): string => path.join(process.cwd(), 'assets', 'fonts');

export const fontName = (face: FontFace, weight: FontWeight): string => `${face}-${weight}`;

let cache: Map<string, Buffer> | null = null;

function load(): Map<string, Buffer> {
  if (cache) return cache;
  const dir = fontsDir();
  const m = new Map<string, Buffer>();
  for (const face of Object.keys(FILES) as FontFace[]) {
    for (const w of [400, 500, 600] as FontWeight[]) m.set(fontName(face, w), fs.readFileSync(path.join(dir, FILES[face][w])));
  }
  cache = m;
  return m;
}

/** The file pdfkit opens as its initial font (so it never loads the built-in Helvetica AFM data). */
export const defaultFontPath = (): string => path.join(fontsDir(), FILES.inter[400]);

/** Registers every face/weight on the document under `${face}-${weight}`. */
export function registerFonts(doc: PDFKit.PDFDocument): void {
  for (const [name, buf] of load()) doc.registerFont(name, buf);
}
