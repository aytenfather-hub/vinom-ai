/**
 * Bidirectional text for pdfkit.
 *
 * pdfkit shapes text with fontkit, which applies the font's Arabic joining (GSUB) and mark positioning (GPOS),
 * but it has no bidi: it lays a string out word by word in logical order, so Arabic words come out in the wrong
 * order and any Latin/number run inside Arabic would be reversed. So we:
 *  1. resolve embedding levels with the Unicode Bidirectional Algorithm (bidi-js, UAX #9);
 *  2. wrap lines on the logical text (measuring with the real shaped widths);
 *  3. per line, split into level runs and reorder them visually (rule L2), mirroring brackets in RTL runs (L4);
 *  4. draw each run on its own: an RTL run that holds Arabic letters goes to fontkit whole (with explicit
 *     features, which makes pdfkit shape the run in one piece), and fontkit shapes it in logical order and
 *     returns the glyphs in visual order; an RTL run of neutrals only (e.g. " – ") is reversed here; LTR runs
 *     (Latin words, numbers, emails) are drawn as they are.
 * Every run is real text with a ToUnicode map, so the PDF stays selectable/searchable.
 */
import bidiFactory from 'bidi-js';
import { fontName, type FontFace, type FontWeight } from './pdf-fonts';

const bidi = bidiFactory();

export type Dir = 'ltr' | 'rtl';
export type Align = 'left' | 'right' | 'center';

export interface TextStyle {
  size: number;
  weight?: FontWeight;
  color?: string;
  opacity?: number;
  /** extra space between glyphs, in pt — applied to Latin runs only (never to Arabic, it would break joining) */
  tracking?: number;
  /** face for runs without Arabic letters (default inter); Arabic letters always use IBM Plex Sans Arabic */
  latin?: FontFace;
  /** tabular figures for amounts */
  tnum?: boolean;
}

export interface Segment {
  text: string;
  rtl: boolean;
  font: string;
  width: number;
  tracking: number;
  features: PDFKit.Mixins.OpenTypeFeatures[];
}
export interface Line {
  segments: Segment[];
  width: number;
}

const ARABIC_LETTER = /\p{Script=Arabic}/u;
const HAS_ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
/** explicit bidi controls: used by the algorithm, never drawn */
const CONTROLS = /[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/g;

export const hasArabic = (s: string): boolean => HAS_ARABIC.test(s);

/** Base direction from the first strong character (P2/P3), defaulting to `fallback`. */
export function detectDir(s: string, fallback: Dir = 'ltr'): Dir {
  for (const ch of s) {
    if (/\p{Script=Arabic}|\p{Script=Hebrew}/u.test(ch) && /\p{L}/u.test(ch)) return 'rtl';
    if (/\p{L}/u.test(ch)) return 'ltr';
  }
  return fallback;
}

function segment(doc: PDFKit.PDFDocument, text: string, rtl: boolean, style: TextStyle): Segment | null {
  let t = text.replace(CONTROLS, '');
  if (!t) return null;
  const weight = style.weight ?? 400;
  const arabic = hasArabic(t);
  const face: FontFace = arabic ? 'plex' : (style.latin ?? 'inter');
  const font = fontName(face, weight);
  // Explicit features make pdfkit lay the whole run out at once (no word splitting), so fontkit sees the full
  // Arabic run and reverses it into visual order itself. Runs of neutrals only are not reversed by fontkit.
  if (rtl && !ARABIC_LETTER.test(t)) t = Array.from(t).reverse().join('');
  const features: PDFKit.Mixins.OpenTypeFeatures[] = ['kern'];
  if (style.tnum && !arabic) features.push('tnum');
  const tracking = rtl || arabic ? 0 : (style.tracking ?? 0);
  doc.font(font).fontSize(style.size);
  const width = doc.widthOfString(t, { features, characterSpacing: tracking });
  return { text: t, rtl, font, width, tracking, features };
}

/**
 * In an RTL paragraph, wraps each Latin/number phrase ("Rival Shop Ltd", "71-75 Shelton Street, …, WC2H 9JQ")
 * in a left-to-right isolate (LRI … PDI), as <bdi> would on the web. Plain UBA treats digits after Arabic
 * letters as Arabic numbers, which turns "71-75" into "75-71" and splits an address into reordered pieces;
 * isolating the phrase keeps it reading as written. A phrase starts and ends on a Latin letter or digit, so
 * surrounding punctuation (the sentence's final ".", "، ", brackets) stays with the Arabic text. Bare numbers and
 * number ranges with spaces ("2026 – 19" inside a date range) are left to plain UBA, which orders them RTL.
 */
const LATIN_PHRASE = /[A-Za-z0-9\u00C0-\u024F](?:[A-Za-z0-9\u00C0-\u024F .,:;\-–—/&'’+@_#%()\u00A0]*[A-Za-z0-9\u00C0-\u024F])?/g;
export function isolateLatin(s: string): string {
  if (!hasArabic(s)) return s;
  // numbers alone ("2026 – 19" in a date range) keep plain UBA order; a number with inner separators
  // ("71-75", "1,200") or any phrase with Latin letters is isolated
  return s.replace(LATIN_PHRASE, (m) =>
    /[A-Za-z\u00C0-\u024F]/.test(m) || (/\D/.test(m) && !/\s/.test(m)) ? `\u2066${m}\u2069` : m,
  );
}

/** Visual segments for the logical range [start, end) of `text`. */
function composeLine(doc: PDFKit.PDFDocument, text: string, levels: Uint8Array, start: number, end: number, style: TextStyle): Line {
  type Run = { start: number; end: number; level: number };
  const runs: Run[] = [];
  for (let i = start; i < end; i++) {
    const last = runs[runs.length - 1];
    if (last && last.level === levels[i]) last.end = i + 1;
    else runs.push({ start: i, end: i + 1, level: levels[i] });
  }
  if (!runs.length) return { segments: [], width: 0 };
  // L2: from the highest level down to the lowest odd level, reverse every maximal sequence at or above it.
  let max = 0;
  let minOdd = Infinity;
  for (const r of runs) {
    max = Math.max(max, r.level);
    if (r.level % 2 === 1) minOdd = Math.min(minOdd, r.level);
  }
  for (let lv = max; lv >= minOdd && lv > 0; lv--) {
    for (let i = 0; i < runs.length; ) {
      if (runs[i].level >= lv) {
        let j = i;
        while (j < runs.length && runs[j].level >= lv) j++;
        const rev = runs.slice(i, j).reverse();
        runs.splice(i, j - i, ...rev);
        i = j;
      } else i++;
    }
  }
  const segments: Segment[] = [];
  for (const r of runs) {
    const rtl = r.level % 2 === 1;
    let s = '';
    for (let i = r.start; i < r.end; i++) s += (rtl && bidi.getMirroredCharacter(text[i])) || text[i];
    const seg = segment(doc, s, rtl, style);
    if (seg) segments.push(seg);
  }
  return { segments, width: segments.reduce((a, s) => a + s.width, 0) };
}

/** Lays `text` out into visual lines, wrapping at spaces to `maxWidth` (no wrapping when omitted). */
export function layoutText(doc: PDFKit.PDFDocument, text: string, style: TextStyle, dir: Dir, maxWidth?: number): Line[] {
  const out: Line[] = [];
  for (const raw of text.split('\n')) {
    const para = dir === 'rtl' ? isolateLatin(raw) : raw;
    const { levels } = bidi.getEmbeddingLevels(para, dir);
    const compose = (s: number, e: number) => {
      while (s < e && para[s] === ' ') s++;
      while (e > s && para[e - 1] === ' ') e--;
      return composeLine(doc, para, levels, s, e, style);
    };
    if (!maxWidth) {
      out.push(compose(0, para.length));
      continue;
    }
    const breaks: number[] = [];
    for (let i = 0; i < para.length; i++) if (para[i] === ' ') breaks.push(i);
    breaks.push(para.length);
    let start = 0;
    let good = -1;
    let goodLine: Line | null = null;
    for (let k = 0; k < breaks.length; k++) {
      const b = breaks[k];
      if (b <= start) continue;
      const line = compose(start, b);
      if (line.width <= maxWidth) {
        good = b;
        goodLine = line;
        continue;
      }
      if (goodLine && good > start) {
        out.push(goodLine);
        start = good + 1;
        goodLine = null;
        good = -1;
        k--; // re-try this break from the new start
        continue;
      }
      // a single token wider than the line (a long URL or email): break it by characters
      let s = start;
      while (s < b) {
        let e = s + 1;
        while (e < b && compose(s, e + 1).width <= maxWidth) e++;
        if (e >= b) break;
        out.push(compose(s, e));
        s = e;
      }
      start = s;
      const rest = compose(start, b);
      good = b;
      goodLine = rest;
    }
    if (goodLine) out.push(goodLine);
    else if (start < para.length) out.push(compose(start, para.length));
  }
  return out;
}

export function measureText(doc: PDFKit.PDFDocument, text: string, style: TextStyle, dir: Dir = 'ltr'): number {
  return Math.max(0, ...layoutText(doc, text, style, dir).map((l) => l.width));
}

export interface DrawOpts {
  x: number;
  /** baseline of the first line */
  y: number;
  /** box width; when omitted, x is the anchor (left edge, right edge or centre per align) and nothing wraps */
  width?: number;
  align?: Align;
  dir?: Dir;
  /** distance between baselines (default 1.42 × size) */
  leading?: number;
  /** clickable link over the drawn lines */
  link?: string;
}

export interface Drawn {
  lines: number;
  width: number;
  /** baseline of the last line */
  lastBaseline: number;
  /** baseline where a following line of the same style would go */
  next: number;
}

type EmbeddedFontInternals = {
  layout?: (text: string, features?: PDFKit.Mixins.OpenTypeFeatures[]) => { glyphs: { id: number; codePoints: number[] }[] };
  subset?: { includeGlyph(id: number): number };
  unicode?: (number[] | undefined)[];
};

/**
 * Text extraction (copy/paste, pdftotext) reads an RTL run back to front, so a ligature glyph mapped to its
 * code points in logical order (lam-alef "لإ", "بر"…) would come out reversed ("إل"). pdfkit fills a glyph's
 * ToUnicode entry the first time it encodes it, so for Arabic runs we fill ligature entries first, reversed.
 * Uses pdfkit internals defensively: if they change, this is skipped and only extraction order suffers.
 */
function primeRtlLigatures(doc: PDFKit.PDFDocument, seg: Segment): void {
  const font = (doc as unknown as { _font?: EmbeddedFontInternals })._font;
  if (!font?.layout || !font.subset || !font.unicode) return;
  for (const g of font.layout(seg.text, seg.features).glyphs) {
    if (g.codePoints.length < 2) continue;
    const gid = font.subset.includeGlyph(g.id);
    if (font.unicode[gid] == null) font.unicode[gid] = [...g.codePoints].reverse();
  }
}

export function drawLines(doc: PDFKit.PDFDocument, lines: Line[], style: TextStyle, o: DrawOpts): Drawn {
  const dir = o.dir ?? 'ltr';
  const align = o.align ?? (dir === 'rtl' ? 'right' : 'left');
  const leading = o.leading ?? style.size * 1.42;
  let y = o.y;
  let maxW = 0;
  doc.save();
  if (style.opacity != null) doc.fillOpacity(style.opacity);
  for (const line of lines) {
    let x: number;
    if (o.width != null) x = align === 'right' ? o.x + o.width - line.width : align === 'center' ? o.x + (o.width - line.width) / 2 : o.x;
    else x = align === 'right' ? o.x - line.width : align === 'center' ? o.x - line.width / 2 : o.x;
    const x0 = x;
    for (const seg of line.segments) {
      doc.font(seg.font).fontSize(style.size).fillColor(style.color ?? '#0B0A0F');
      if (seg.rtl && hasArabic(seg.text)) primeRtlLigatures(doc, seg);
      doc.text(seg.text, x, y, {
        lineBreak: false,
        baseline: 'alphabetic',
        features: seg.features,
        ...(seg.tracking ? { characterSpacing: seg.tracking } : {}),
      });
      x += seg.width;
    }
    if (o.link && line.width > 0) doc.link(x0, y - style.size, line.width, style.size * 1.3, o.link);
    maxW = Math.max(maxW, line.width);
    y += leading;
  }
  doc.restore();
  return { lines: lines.length, width: maxW, lastBaseline: y - leading, next: y };
}

/** Lays out and draws `text`; returns where the next line would go. */
export function drawText(doc: PDFKit.PDFDocument, text: string, style: TextStyle, o: DrawOpts): Drawn {
  const lines = layoutText(doc, text, style, o.dir ?? 'ltr', o.width);
  return drawLines(doc, lines, style, o);
}
