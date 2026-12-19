/**
 * VINOM AI — file type from the first bytes (magic numbers), never from the name or the declared MIME.
 * Used for user uploads and for every provider output we copy into Storage. Pure, unit-tested.
 */
export type SniffKind = 'image' | 'video' | 'audio';
export interface Sniffed {
  kind: SniffKind;
  mime: string;
  ext: string;
  width?: number;
  height?: number;
}

const ascii = (b: Uint8Array, at: number, len: number) => String.fromCharCode(...b.subarray(at, at + len));
const u16be = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1];
const u16le = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u24le = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);
const u32be = (b: Uint8Array, at: number) => ((b[at] << 24) >>> 0) + (b[at + 1] << 16) + (b[at + 2] << 8) + b[at + 3];

function jpegSize(b: Uint8Array): { width: number; height: number } | undefined {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return undefined;
    const marker = b[i + 1];
    const len = u16be(b, i + 2);
    // SOF0..SOF15 except DHT(C4), JPG(C8), DAC(CC)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: u16be(b, i + 5), width: u16be(b, i + 7) };
    }
    i += 2 + len;
  }
  return undefined;
}

/** Walk ISO BMFF boxes in [from, to): yields type, payload start and box end. 64-bit sizes supported. */
function* boxes(b: Uint8Array, from: number, to: number): Generator<{ type: string; body: number; end: number }> {
  let at = from;
  while (at + 8 <= to) {
    let size = u32be(b, at);
    const type = ascii(b, at + 4, 4);
    let body = at + 8;
    if (size === 1) {
      if (at + 16 > to) return;
      size = u32be(b, at + 8) * 2 ** 32 + u32be(b, at + 12);
      body = at + 16;
    } else if (size === 0) size = to - at; // box runs to the end
    if (size < body - at) return;
    const end = Math.min(to, at + size);
    yield { type, body, end };
    at = at + size;
  }
}

/**
 * MP4 / MOV display size and length from the box tree (moov → mvhd, moov → trak → tkhd). The first track
 * with a non-zero size is the picture; a 90°/270° rotation matrix swaps width and height.
 */
export function mp4Info(b: Uint8Array): { width?: number; height?: number; durationSec?: number } {
  const out: { width?: number; height?: number; durationSec?: number } = {};
  for (const top of boxes(b, 0, b.length)) {
    if (top.type !== 'moov') continue;
    for (const box of boxes(b, top.body, top.end)) {
      if (box.type === 'mvhd' && box.body + 32 <= box.end) {
        const v1 = b[box.body] === 1;
        const scale = u32be(b, box.body + (v1 ? 20 : 12));
        const dur = v1 ? u32be(b, box.body + 24) * 2 ** 32 + u32be(b, box.body + 28) : u32be(b, box.body + 16);
        if (scale > 0 && dur > 0) out.durationSec = +(dur / scale).toFixed(2);
      }
      if (box.type === 'trak' && out.width === undefined) {
        for (const tk of boxes(b, box.body, box.end)) {
          if (tk.type !== 'tkhd') continue;
          const v1 = b[tk.body] === 1;
          const matrixAt = tk.body + (v1 ? 52 : 40);
          const sizeAt = matrixAt + 36;
          if (sizeAt + 8 > tk.end) break;
          const w = u32be(b, sizeAt) >>> 16;
          const h = u32be(b, sizeAt + 4) >>> 16;
          if (w > 0 && h > 0) {
            const rotated = u32be(b, matrixAt) === 0; // 16.16 cos θ = 0 → 90° or 270°
            out.width = rotated ? h : w;
            out.height = rotated ? w : h;
          }
        }
      }
    }
    break;
  }
  return out;
}

export function sniff(b: Uint8Array): Sniffed | null {
  if (b.length < 12) return null;
  // images
  if (b[0] === 0x89 && ascii(b, 1, 3) === 'PNG') return { kind: 'image', mime: 'image/png', ext: 'png', width: u32be(b, 16), height: u32be(b, 20) };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { kind: 'image', mime: 'image/jpeg', ext: 'jpg', ...jpegSize(b) };
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') {
    const chunk = ascii(b, 12, 4);
    let dim: { width: number; height: number } | undefined;
    if (chunk === 'VP8X' && b.length >= 30) dim = { width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
    else if (chunk === 'VP8 ' && b.length >= 30) dim = { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
    else if (chunk === 'VP8L' && b.length >= 25) {
      const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
      dim = { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    return { kind: 'image', mime: 'image/webp', ext: 'webp', ...dim };
  }
  if (ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a') return { kind: 'image', mime: 'image/gif', ext: 'gif', width: u16le(b, 6), height: u16le(b, 8) };
  // ISO BMFF: mp4 / mov / m4a
  if (ascii(b, 4, 4) === 'ftyp') {
    const brand = ascii(b, 8, 4);
    if (brand === 'M4A ' || brand === 'M4B ') return { kind: 'audio', mime: 'audio/mp4', ext: 'm4a' };
    if (/^(avif|avis|heic|heix|mif1)$/.test(brand)) return null; // still images we do not accept
    const { width, height } = mp4Info(b);
    if (brand === 'qt  ') return { kind: 'video', mime: 'video/quicktime', ext: 'mov', width, height };
    return { kind: 'video', mime: 'video/mp4', ext: 'mp4', width, height };
  }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { kind: 'video', mime: 'video/webm', ext: 'webm' };
  // audio
  if (ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return { kind: 'audio', mime: 'audio/mpeg', ext: 'mp3' };
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WAVE') return { kind: 'audio', mime: 'audio/wav', ext: 'wav' };
  if (ascii(b, 0, 4) === 'OggS') return { kind: 'audio', mime: 'audio/ogg', ext: 'ogg' };
  if (ascii(b, 0, 4) === 'fLaC') return { kind: 'audio', mime: 'audio/flac', ext: 'flac' };
  return null;
}
