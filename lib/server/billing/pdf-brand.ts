/**
 * Vector brand marks and the QR code for billing PDFs — drawn as PDF paths (crisp in print, no raster images).
 * The logos are read from the brand's own SVGs in public/brand, so the PDF always matches the site.
 */
import fs from 'node:fs';
import path from 'node:path';
import QRCode from 'qrcode';

type Shape =
  | { kind: 'rect'; w: number; h: number; rx: number; fill: string; t: Transform }
  | { kind: 'path'; d: string; fill: string; t: Transform };
type Transform = { tx: number; ty: number; s: number };

export interface Svg {
  viewBox: [number, number, number, number];
  shapes: Shape[];
}

const attr = (s: string, name: string): string | undefined => new RegExp(`\\s${name}="([^"]*)"`).exec(s)?.[1];

function parseTransform(s: string | undefined): Transform {
  const t: Transform = { tx: 0, ty: 0, s: 1 };
  if (!s) return t;
  const tr = /translate\(\s*([-\d.]+)[\s,]+([-\d.]+)\s*\)/.exec(s);
  if (tr) {
    t.tx = Number(tr[1]);
    t.ty = Number(tr[2]);
  }
  const sc = /scale\(\s*([-\d.]+)\s*\)/.exec(s);
  if (sc) t.s = Number(sc[1]);
  return t;
}

const combine = (outer: Transform, inner: Transform): Transform => ({
  tx: outer.tx + inner.tx * outer.s,
  ty: outer.ty + inner.ty * outer.s,
  s: outer.s * inner.s,
});

/** A tiny reader for our own flat brand SVGs: <rect>, <path>, one level of <g transform="translate() scale()">. */
export function parseBrandSvg(src: string): Svg {
  const vb = (attr(src, 'viewBox') ?? '0 0 100 100').split(/[\s,]+/).map(Number) as Svg['viewBox'];
  const shapes: Shape[] = [];
  const stack: Transform[] = [{ tx: 0, ty: 0, s: 1 }];
  const tags = /<(\/?)(g|rect|path)\b([^>]*?)(\/?)>/g;
  for (let m; (m = tags.exec(src)); ) {
    const [, close, tag, attrs, selfClose] = m;
    const cur = stack[stack.length - 1];
    if (tag === 'g') {
      if (close) stack.pop();
      else if (!selfClose) stack.push(combine(cur, parseTransform(attr(attrs, 'transform'))));
      continue;
    }
    const t = combine(cur, parseTransform(attr(attrs, 'transform')));
    const fill = attr(attrs, 'fill') ?? '#000000';
    if (tag === 'rect') {
      shapes.push({ kind: 'rect', w: Number(attr(attrs, 'width')), h: Number(attr(attrs, 'height')), rx: Number(attr(attrs, 'rx') ?? 0), fill, t });
    } else {
      const d = attr(attrs, 'd');
      if (d) shapes.push({ kind: 'path', d, fill, t });
    }
  }
  return { viewBox: vb, shapes };
}

const svgCache = new Map<string, Svg | null>();

/** Reads public/brand/<file> (null if it is missing, so a renderer can fall back to text). */
export function brandSvg(file: string): Svg | null {
  if (!svgCache.has(file)) {
    try {
      svgCache.set(file, parseBrandSvg(fs.readFileSync(path.join(process.cwd(), 'public', 'brand', file), 'utf8')));
    } catch {
      svgCache.set(file, null);
    }
  }
  return svgCache.get(file) ?? null;
}

/** Horizontal extent [minX, maxX] of the shapes in SVG units (paths measured roughly from their coordinates). */
export function svgExtent(svg: Svg, keep: (s: Shape) => boolean = () => true): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const sh of svg.shapes.filter(keep)) {
    if (sh.kind === 'rect') {
      min = Math.min(min, sh.t.tx);
      max = Math.max(max, sh.t.tx + sh.w * sh.t.s);
      continue;
    }
    // absolute commands only in our SVGs; every even number after M/L/Q/C/Z groups is an x, H gives x too
    const tokens = sh.d.match(/[MLHVQCZmlhvqcz]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
    let cmd = 'M';
    let idx = 0;
    for (const tk of tokens) {
      if (/[A-Za-z]/.test(tk)) {
        cmd = tk.toUpperCase();
        idx = 0;
        continue;
      }
      const isX = cmd === 'H' || (cmd !== 'V' && idx % 2 === 0);
      idx++;
      if (!isX) continue;
      const x = sh.t.tx + Number(tk) * sh.t.s;
      min = Math.min(min, x);
      max = Math.max(max, x);
    }
  }
  return [min, max];
}

/** Draws the SVG with its viewBox origin at (x, y), `scale` pt per SVG unit. */
export function drawSvg(doc: PDFKit.PDFDocument, svg: Svg, x: number, y: number, scale: number, opts: { keep?: (s: Shape) => boolean; recolor?: (fill: string) => string } = {}): void {
  for (const sh of svg.shapes) {
    if (opts.keep && !opts.keep(sh)) continue;
    const fill = opts.recolor ? opts.recolor(sh.fill) : sh.fill;
    doc.save();
    doc.translate(x + (sh.t.tx - svg.viewBox[0]) * scale, y + (sh.t.ty - svg.viewBox[1]) * scale);
    doc.scale(sh.t.s * scale);
    if (sh.kind === 'rect') doc.roundedRect(0, 0, sh.w, sh.h, sh.rx).fill(fill);
    else doc.path(sh.d).fill(fill, 'nonzero');
    doc.restore();
  }
}

/** QR code as vector modules (error correction M), `size` pt square including a 2-module quiet zone. */
export function drawQr(doc: PDFKit.PDFDocument, text: string, x: number, y: number, size: number, color: string): void {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  const quiet = 2;
  const m = size / (n + quiet * 2);
  doc.save();
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!qr.modules.get(r, c)) {
        c++;
        continue;
      }
      let e = c;
      while (e < n && qr.modules.get(r, e)) e++;
      // a hair of overlap so adjacent modules never show seams in viewers
      doc.rect(x + (quiet + c) * m, y + (quiet + r) * m, (e - c) * m + 0.02, m + 0.02);
      c = e;
    }
  }
  doc.fill(color);
  doc.restore();
}
