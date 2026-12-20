/**
 * VINOM AI — machine-readable "made by AI" label on every stored output (Terms 11.1, AUP 3.5, EU AI Act Art. 50).
 *
 * The label is written WITHOUT re-encoding: the media bytes (pixels, frames, samples) are never touched, and
 * everything the provider embedded (EXIF, ICC, its own XMP, other chunks) is kept. Only a metadata block is added:
 *   - PNG  : an iTXt "XML:com.adobe.xmp" chunk after IHDR (an existing XMP chunk is merged, not replaced)
 *   - JPEG : an APP1 XMP segment after the leading APP0/APP1 segments (an existing XMP segment is merged)
 *   - WebP : an "XMP " chunk (a simple VP8/VP8L file is lifted to the extended VP8X layout to carry it)
 *   - MP4 / MOV / M4A : a top-level XMP uuid box appended at the end (no sample offsets move)
 *   - MP3  : ID3v2 TXXX:DigitalSourceType + COMM frames (added to an existing ID3v2.3/2.4 tag, or a new tag)
 *   - WAV  : a LIST/INFO chunk with an ICMT comment
 * The XMP carries IPTC `Iptc4xmpExt:DigitalSourceType = trainedAlgorithmicMedia` and a short dc:description.
 *
 * A file that already carries a C2PA manifest (signed Content Credentials, e.g. from the model provider) is left
 * byte-for-byte as is: inserting anything would break the manifest's signed hash, and the manifest already says
 * the file is AI-generated. Any other format, or any parsing doubt, also leaves the file unchanged. Pure, never throws.
 */
import { inflateSync } from 'node:zlib';

export const DIGITAL_SOURCE_TYPE = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';
export const AI_DESCRIPTION = 'Created with VINOM AI (vinomai.com)';

export type LabelResult = { bytes: Uint8Array; labelled: boolean; format: string; reason?: string };

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: false });
const ascii = (b: Uint8Array, at: number, len: number) => String.fromCharCode(...b.subarray(at, at + len));
const u16be = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1];
const u32be = (b: Uint8Array, at: number) => ((b[at] << 24) >>> 0) + (b[at + 1] << 16) + (b[at + 2] << 8) + b[at + 3];
const u32le = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
const be32 = (n: number) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const le32 = (n: number) => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);
const le24 = (n: number) => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255]);

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.byteLength, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.byteLength; }
  return out;
}

function indexOf(hay: Uint8Array, needle: Uint8Array, from = 0): number {
  outer: for (let i = from; i <= hay.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}

/** Signed Content Credentials (C2PA JUMBF) present anywhere in the file. */
export function hasC2pa(b: Uint8Array): boolean {
  return indexOf(b, enc.encode('jumb')) >= 0 && indexOf(b, enc.encode('c2pa')) >= 0;
}

// ------------------------------------------------------------------ XMP
const NS = {
  x: 'adobe:ns:meta/',
  rdf: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#',
  iptc: 'http://iptc.org/std/Iptc4xmpExt/2008-02-29/',
  dc: 'http://purl.org/dc/elements/1.1/',
  xmp: 'http://ns.adobe.com/xap/1.0/',
};

function ourDescription(opts: { sourceType: boolean; description: boolean; creatorTool: boolean }): string {
  const attrs = [
    `xmlns:Iptc4xmpExt="${NS.iptc}"`, `xmlns:dc="${NS.dc}"`, `xmlns:xmp="${NS.xmp}"`,
    opts.sourceType ? `Iptc4xmpExt:DigitalSourceType="${DIGITAL_SOURCE_TYPE}"` : '',
    opts.creatorTool ? 'xmp:CreatorTool="VINOM AI"' : '',
  ].filter(Boolean).join('\n    ');
  const body = opts.description ? `\n   <dc:description><rdf:Alt><rdf:li xml:lang="x-default">${AI_DESCRIPTION}</rdf:li></rdf:Alt></dc:description>\n  ` : '';
  return `<rdf:Description rdf:about=""\n    ${attrs}${body ? `>${body}</rdf:Description>` : '/>'}`;
}

/** A fresh XMP packet with our label. */
export function buildXmp(): string {
  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="${NS.x}">
 <rdf:RDF xmlns:rdf="${NS.rdf}">
  ${ourDescription({ sourceType: true, description: true, creatorTool: true })}
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}

/**
 * Adds our label to an existing XMP packet as an extra rdf:Description (valid XMP), keeping every existing
 * property. A property the file already has (the provider's own DigitalSourceType or description) is not repeated.
 * Returns null when nothing needs adding, undefined when the packet cannot be read safely.
 */
export function mergeXmp(existing: string): string | null | undefined {
  const hasType = /DigitalSourceType/.test(existing);
  const hasDesc = /dc:description|<description/i.test(existing) || /:description\s*=/.test(existing);
  const hasTool = /CreatorTool/.test(existing);
  if (hasType && hasDesc) return null;
  const close = existing.lastIndexOf('</rdf:RDF>');
  if (close < 0) return undefined;
  const add = ourDescription({ sourceType: !hasType, description: !hasDesc, creatorTool: !hasTool });
  return `${existing.slice(0, close)}  ${add}\n ${existing.slice(close)}`;
}

// ------------------------------------------------------------------ PNG
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(parts: Uint8Array[]): number {
  let c = 0xffffffff;
  for (const p of parts) for (let i = 0; i < p.length; i++) c = CRC_TABLE[(c ^ p[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const t = enc.encode(type);
  return concat([be32(data.byteLength), t, data, be32(crc32([t, data]))]);
}
const XMP_KEY = 'XML:com.adobe.xmp';
function pngXmpChunk(xmp: string): Uint8Array {
  // keyword \0, compression flag 0, method 0, language "" \0, translated keyword "" \0, UTF-8 text
  return pngChunk('iTXt', concat([enc.encode(XMP_KEY), new Uint8Array([0, 0, 0, 0, 0]), enc.encode(xmp)]));
}

function labelPng(b: Uint8Array): LabelResult {
  const chunks: { type: string; start: number; data: number; end: number }[] = [];
  let at = 8;
  while (at + 12 <= b.length) {
    const len = u32be(b, at);
    const type = ascii(b, at + 4, 4);
    const end = at + 12 + len;
    if (end > b.length) return { bytes: b, labelled: false, format: 'png', reason: 'truncated' };
    chunks.push({ type, start: at, data: at + 8, end });
    at = end;
    if (type === 'IEND') break;
  }
  if (chunks[0]?.type !== 'IHDR' || !chunks.some((c) => c.type === 'IEND')) return { bytes: b, labelled: false, format: 'png', reason: 'unreadable' };
  if (chunks.some((c) => c.type === 'caBX')) return { bytes: b, labelled: false, format: 'png', reason: 'c2pa' };
  // the provider's XMP may sit in an iTXt, zTXt (compressed) or tEXt chunk; ours replaces it in place, merged
  const existing = chunks.find((c) => (c.type === 'iTXt' || c.type === 'zTXt' || c.type === 'tEXt') && ascii(b, c.data, XMP_KEY.length + 1) === `${XMP_KEY}\0`);
  if (existing) {
    const d = b.subarray(existing.data, existing.end - 4);
    let p = XMP_KEY.length + 1;
    let text: string;
    if (existing.type === 'tEXt') text = Buffer.from(d.subarray(p)).toString('latin1');
    else if (existing.type === 'zTXt') text = dec.decode(inflateSync(d.subarray(p + 1)));
    else {
      const compressed = d[p] === 1;
      p += 2; // flag + method
      p = d.indexOf(0, p) + 1; // language tag
      if (p <= 0) return { bytes: b, labelled: false, format: 'png', reason: 'unreadable_xmp' };
      p = d.indexOf(0, p) + 1; // translated keyword
      if (p <= 0) return { bytes: b, labelled: false, format: 'png', reason: 'unreadable_xmp' };
      text = compressed ? dec.decode(inflateSync(d.subarray(p))) : dec.decode(d.subarray(p));
    }
    const merged = mergeXmp(text);
    if (merged === null) return { bytes: b, labelled: false, format: 'png', reason: 'already_labelled' };
    if (merged === undefined) return { bytes: b, labelled: false, format: 'png', reason: 'unreadable_xmp' };
    return { bytes: concat([b.subarray(0, existing.start), pngXmpChunk(merged), b.subarray(existing.end)]), labelled: true, format: 'png' };
  }
  const ihdr = chunks[0];
  return { bytes: concat([b.subarray(0, ihdr.end), pngXmpChunk(buildXmp()), b.subarray(ihdr.end)]), labelled: true, format: 'png' };
}

// ------------------------------------------------------------------ JPEG
const JPEG_XMP_NS = 'http://ns.adobe.com/xap/1.0/\0';
function jpegXmpSegment(xmp: string): Uint8Array | null {
  const payload = concat([enc.encode(JPEG_XMP_NS), enc.encode(xmp)]);
  if (payload.byteLength + 2 > 0xffff) return null;
  return concat([new Uint8Array([0xff, 0xe1]), new Uint8Array([((payload.byteLength + 2) >> 8) & 255, (payload.byteLength + 2) & 255]), payload]);
}

function labelJpeg(b: Uint8Array): LabelResult {
  let at = 2;
  let insertAt = 2;
  let leading = true;
  let xmpSeg: { start: number; end: number } | null = null;
  while (at + 4 <= b.length) {
    if (b[at] !== 0xff) return { bytes: b, labelled: false, format: 'jpeg', reason: 'unreadable' };
    const marker = b[at + 1];
    if (marker === 0xff) { at++; continue; } // fill byte
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { at += 2; leading = false; continue; }
    if (marker === 0xda || marker === 0xd9) break; // image data starts: no metadata after this point
    const len = u16be(b, at + 2);
    const end = at + 2 + len;
    if (len < 2 || end > b.length) return { bytes: b, labelled: false, format: 'jpeg', reason: 'truncated' };
    if (marker === 0xeb && indexOf(b.subarray(at, end), enc.encode('c2pa')) >= 0) return { bytes: b, labelled: false, format: 'jpeg', reason: 'c2pa' };
    if (marker === 0xe1 && ascii(b, at + 4, JPEG_XMP_NS.length) === JPEG_XMP_NS && !xmpSeg) xmpSeg = { start: at, end };
    if (leading && (marker === 0xe0 || marker === 0xe1)) insertAt = end;
    else leading = false;
    at = end;
  }
  if (xmpSeg) {
    const text = dec.decode(b.subarray(xmpSeg.start + 4 + JPEG_XMP_NS.length, xmpSeg.end));
    const merged = mergeXmp(text);
    if (merged === null) return { bytes: b, labelled: false, format: 'jpeg', reason: 'already_labelled' };
    const seg = merged === undefined ? null : jpegXmpSegment(merged);
    if (!seg) return { bytes: b, labelled: false, format: 'jpeg', reason: 'unreadable_xmp' };
    return { bytes: concat([b.subarray(0, xmpSeg.start), seg, b.subarray(xmpSeg.end)]), labelled: true, format: 'jpeg' };
  }
  const seg = jpegXmpSegment(buildXmp())!;
  return { bytes: concat([b.subarray(0, insertAt), seg, b.subarray(insertAt)]), labelled: true, format: 'jpeg' };
}

// ------------------------------------------------------------------ WebP
function riffChunk(type: string, data: Uint8Array): Uint8Array {
  return concat([enc.encode(type), le32(data.byteLength), data, data.byteLength % 2 ? new Uint8Array([0]) : new Uint8Array(0)]);
}

function labelWebp(b: Uint8Array): LabelResult {
  if (u32le(b, 4) + 8 !== b.length) return { bytes: b, labelled: false, format: 'webp', reason: 'size_mismatch' };
  const chunks: { type: string; start: number; data: number; size: number; end: number }[] = [];
  let at = 12;
  while (at + 8 <= b.length) {
    const type = ascii(b, at, 4);
    const size = u32le(b, at + 4);
    const end = at + 8 + size + (size % 2);
    if (end > b.length) return { bytes: b, labelled: false, format: 'webp', reason: 'truncated' };
    chunks.push({ type, start: at, data: at + 8, size, end });
    at = end;
  }
  if (!chunks.length) return { bytes: b, labelled: false, format: 'webp', reason: 'unreadable' };
  if (chunks.some((c) => c.type === 'C2PA')) return { bytes: b, labelled: false, format: 'webp', reason: 'c2pa' };
  const header = (body: Uint8Array) => concat([enc.encode('RIFF'), le32(body.byteLength + 4), enc.encode('WEBP'), body]);

  const first = chunks[0];
  if (first.type === 'VP8X') {
    const existing = chunks.find((c) => c.type === 'XMP ');
    let xmpChunk: Uint8Array;
    if (existing) {
      const merged = mergeXmp(dec.decode(b.subarray(existing.data, existing.data + existing.size)));
      if (merged === null) return { bytes: b, labelled: false, format: 'webp', reason: 'already_labelled' };
      if (merged === undefined) return { bytes: b, labelled: false, format: 'webp', reason: 'unreadable_xmp' };
      xmpChunk = riffChunk('XMP ', enc.encode(merged));
    } else xmpChunk = riffChunk('XMP ', enc.encode(buildXmp()));
    const vp8x = b.slice(first.start, first.end);
    vp8x[8] |= 0x04; // XMP metadata flag
    const rest = chunks.slice(1).filter((c) => c !== existing).map((c) => b.subarray(c.start, c.end));
    return { bytes: header(concat([vp8x, ...rest, xmpChunk])), labelled: true, format: 'webp' };
  }
  if (chunks.length !== 1 || (first.type !== 'VP8 ' && first.type !== 'VP8L')) return { bytes: b, labelled: false, format: 'webp', reason: 'unknown_layout' };
  // simple file → extended layout: VP8X (canvas size + flags), the untouched bitstream chunk, then XMP
  let w = 0, h = 0, alpha = false;
  const d = first.data;
  if (first.type === 'VP8 ') {
    if (b[d + 3] !== 0x9d || b[d + 4] !== 0x01 || b[d + 5] !== 0x2a) return { bytes: b, labelled: false, format: 'webp', reason: 'unreadable' };
    w = (b[d + 6] | (b[d + 7] << 8)) & 0x3fff;
    h = (b[d + 8] | (b[d + 9] << 8)) & 0x3fff;
  } else {
    if (b[d] !== 0x2f) return { bytes: b, labelled: false, format: 'webp', reason: 'unreadable' };
    const bits = u32le(b, d + 1);
    w = (bits & 0x3fff) + 1;
    h = ((bits >>> 14) & 0x3fff) + 1;
    alpha = ((bits >>> 28) & 1) === 1;
  }
  if (!w || !h) return { bytes: b, labelled: false, format: 'webp', reason: 'unreadable' };
  const vp8x = riffChunk('VP8X', concat([new Uint8Array([0x04 | (alpha ? 0x10 : 0), 0, 0, 0]), le24(w - 1), le24(h - 1)]));
  return { bytes: header(concat([vp8x, b.subarray(first.start, first.end), riffChunk('XMP ', enc.encode(buildXmp()))])), labelled: true, format: 'webp' };
}

// ------------------------------------------------------------------ MP4 / MOV / M4A (ISO BMFF)
const XMP_UUID = new Uint8Array([0xbe, 0x7a, 0xcf, 0xcb, 0x97, 0xa9, 0x42, 0xe8, 0x9c, 0x71, 0x99, 0x94, 0x91, 0xe3, 0xaf, 0xac]);
const C2PA_UUID = new Uint8Array([0xd8, 0xfe, 0xc3, 0xd6, 0x1b, 0x0e, 0x48, 0x3c, 0x92, 0x97, 0x58, 0x28, 0x87, 0x7e, 0xc4, 0x81]);
const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

function labelBmff(b: Uint8Array): LabelResult {
  let at = 0;
  let sawMoov = false;
  while (at < b.length) {
    if (at + 8 > b.length) return { bytes: b, labelled: false, format: 'mp4', reason: 'truncated' };
    let size = u32be(b, at);
    const type = ascii(b, at + 4, 4);
    let head = 8;
    if (size === 1) { size = u32be(b, at + 8) * 2 ** 32 + u32be(b, at + 12); head = 16; }
    // size 0 = "runs to the end of the file": anything appended would be swallowed by that box
    if (size === 0 || size < head || at + size > b.length) return { bytes: b, labelled: false, format: 'mp4', reason: 'open_ended' };
    if (type === 'moov') sawMoov = true;
    if (type === 'uuid') {
      const id = b.subarray(at + head, at + head + 16);
      if (sameBytes(id, C2PA_UUID)) return { bytes: b, labelled: false, format: 'mp4', reason: 'c2pa' };
      if (sameBytes(id, XMP_UUID)) return { bytes: b, labelled: false, format: 'mp4', reason: 'has_xmp' };
    }
    at += size;
  }
  if (ascii(b, 4, 4) !== 'ftyp' || !sawMoov) return { bytes: b, labelled: false, format: 'mp4', reason: 'unreadable' };
  const xmp = enc.encode(buildXmp());
  const box = concat([be32(8 + 16 + xmp.byteLength), enc.encode('uuid'), XMP_UUID, xmp]);
  return { bytes: concat([b, box]), labelled: true, format: 'mp4' };
}

// ------------------------------------------------------------------ MP3 (ID3v2)
const syncsafe = (n: number) => new Uint8Array([(n >>> 21) & 0x7f, (n >>> 14) & 0x7f, (n >>> 7) & 0x7f, n & 0x7f]);
const unsyncsafe = (b: Uint8Array, at: number) => (b[at] << 21) | (b[at + 1] << 14) | (b[at + 2] << 7) | b[at + 3];
const latin1 = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0) & 0xff));

function id3Frames(version: 3 | 4): Uint8Array {
  const frame = (id: string, data: Uint8Array) => concat([enc.encode(id), version === 4 ? syncsafe(data.byteLength) : be32(data.byteLength), new Uint8Array([0, 0]), data]);
  return concat([
    frame('TXXX', concat([new Uint8Array([0]), latin1('DigitalSourceType'), new Uint8Array([0]), latin1(DIGITAL_SOURCE_TYPE)])),
    frame('COMM', concat([new Uint8Array([0]), latin1('eng'), new Uint8Array([0]), latin1(AI_DESCRIPTION)])),
  ]);
}

function labelMp3(b: Uint8Array): LabelResult {
  if (ascii(b, 0, 3) !== 'ID3') {
    const frames = id3Frames(3);
    return { bytes: concat([enc.encode('ID3'), new Uint8Array([3, 0, 0]), syncsafe(frames.byteLength), frames, b]), labelled: true, format: 'mp3' };
  }
  const version = b[3];
  const flags = b[5];
  if ((version !== 3 && version !== 4) || flags & 0xc0 || flags & 0x10) return { bytes: b, labelled: false, format: 'mp3', reason: 'id3_layout' };
  const tagSize = unsyncsafe(b, 6);
  const tagEnd = 10 + tagSize;
  if (tagEnd > b.length) return { bytes: b, labelled: false, format: 'mp3', reason: 'truncated' };
  if (indexOf(b.subarray(0, tagEnd), latin1(AI_DESCRIPTION)) >= 0) return { bytes: b, labelled: false, format: 'mp3', reason: 'already_labelled' };
  // walk frames to the start of the padding
  let at = 10;
  while (at + 10 <= tagEnd && b[at] !== 0) {
    const size = version === 4 ? unsyncsafe(b, at + 4) : u32be(b, at + 4);
    if (at + 10 + size > tagEnd) return { bytes: b, labelled: false, format: 'mp3', reason: 'unreadable' };
    at += 10 + size;
  }
  const frames = concat([b.subarray(10, at), id3Frames(version)]);
  const padding = new Uint8Array(Math.max(0, tagEnd - at));
  const body = concat([frames, padding]);
  return { bytes: concat([b.subarray(0, 6), syncsafe(body.byteLength), body, b.subarray(tagEnd)]), labelled: true, format: 'mp3' };
}

// ------------------------------------------------------------------ WAV
function labelWav(b: Uint8Array): LabelResult {
  if (u32le(b, 4) + 8 !== b.length) return { bytes: b, labelled: false, format: 'wav', reason: 'size_mismatch' };
  const text = latin1(`${AI_DESCRIPTION}. DigitalSourceType: ${DIGITAL_SOURCE_TYPE}\0`);
  const list = riffChunk('LIST', concat([enc.encode('INFO'), riffChunk('ICMT', text)]));
  const body = concat([b.subarray(12), list]);
  return { bytes: concat([enc.encode('RIFF'), le32(body.byteLength + 4), enc.encode('WAVE'), body]), labelled: true, format: 'wav' };
}

// ------------------------------------------------------------------ entry point
export function formatOf(b: Uint8Array): string {
  if (b.length < 12) return 'unknown';
  if (PNG_SIG.every((x, i) => b[i] === x)) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WAVE') return 'wav';
  if (ascii(b, 4, 4) === 'ftyp') return 'mp4';
  if (ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x06) !== 0)) return 'mp3';
  return 'unknown';
}

/** Adds the AI label to one output file. Never throws; on any doubt the original bytes come back unchanged. */
export function labelAiOutput(bytes: Uint8Array): LabelResult {
  const format = formatOf(bytes);
  try {
    if (format === 'unknown') return { bytes, labelled: false, format, reason: 'unsupported' };
    if (hasC2pa(bytes)) return { bytes, labelled: false, format, reason: 'c2pa' };
    switch (format) {
      case 'png': return labelPng(bytes);
      case 'jpeg': return labelJpeg(bytes);
      case 'webp': return labelWebp(bytes);
      case 'mp4': return labelBmff(bytes);
      case 'mp3': return labelMp3(bytes);
      case 'wav': return labelWav(bytes);
    }
  } catch (e) {
    return { bytes, labelled: false, format, reason: `error:${e instanceof Error ? e.message.slice(0, 80) : 'unknown'}` };
  }
  return { bytes, labelled: false, format, reason: 'unsupported' };
}
