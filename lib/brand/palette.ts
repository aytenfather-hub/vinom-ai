/**
 * Brand colours from a logo, in the browser (free): RGBA pixels → up to `max` distinct #rrggbb colours, most used first.
 * The logo's own background (the colour that fills its border) and transparent pixels are left out.
 */
type RGB = [number, number, number];
const hex = ([r, g, b]: RGB) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const dist = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const bin = (r: number, g: number, b: number) => ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);

export function extractPalette(data: Uint8ClampedArray | number[], width: number, height: number, max = 5): string[] {
  const n = width * height;
  if (!n || data.length < n * 4) return [];
  const sums = new Map<number, { r: number; g: number; b: number; c: number }>();
  const border = new Map<number, number>();
  let borderTotal = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (data[o + 3] < 200) continue; // transparent
    const r = data[o], g = data[o + 1], b = data[o + 2];
    const k = bin(r, g, b);
    const s = sums.get(k) ?? { r: 0, g: 0, b: 0, c: 0 };
    s.r += r; s.g += g; s.b += b; s.c++;
    sums.set(k, s);
    const x = i % width, y = (i / width) | 0;
    if (x === 0 || y === 0 || x === width - 1 || y === height - 1) { border.set(k, (border.get(k) ?? 0) + 1); borderTotal++; }
  }
  // background: one colour fills most of the border
  let bg: RGB | null = null;
  const topBorder = [...border.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topBorder && borderTotal && topBorder[1] / borderTotal > 0.5) {
    const s = sums.get(topBorder[0])!;
    bg = [s.r / s.c, s.g / s.c, s.b / s.c];
  }
  const total = [...sums.values()].reduce((a, s) => a + s.c, 0);
  const candidates = [...sums.values()]
    .map((s) => ({ rgb: [s.r / s.c, s.g / s.c, s.b / s.c] as RGB, c: s.c }))
    .filter((x) => x.c / total > 0.004 && !(bg && dist(x.rgb, bg) < 40))
    .sort((a, b) => b.c - a.c);
  const out: RGB[] = [];
  for (const x of candidates) {
    if (out.every((o) => dist(o, x.rgb) > 48)) out.push(x.rgb);
    if (out.length >= max) break;
  }
  return out.map(hex);
}

/** Readable text on a colour: dark ink on light colours, white on dark ones (WCAG relative luminance). */
export function inkOn(color: string): '#0b0b0f' | '#ffffff' {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#0b0b0f' : '#ffffff';
}
