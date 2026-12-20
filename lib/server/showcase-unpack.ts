/**
 * Showcase media (T5): read a plain ustar archive of rendition files and keep only what may be published in the
 * public `site-media` bucket under v2/: a flat, lower-case file name, a known extension, the matching magic bytes,
 * and a sane size. Everything else is skipped with a reason. No paths, links or directories are ever honoured.
 */

export type ShowcaseFile = { name: string; mime: string; bytes: Buffer };
export type Skipped = { name: string; reason: 'name' | 'type' | 'size' | 'not_a_file' };

const MAX_FILE = 50 * 1024 * 1024;
const NAME = /^[a-z0-9-]{1,64}\.(mp4|webm|webp|avif)$/;
const MIME: Record<string, string> = { mp4: 'video/mp4', webm: 'video/webm', webp: 'image/webp', avif: 'image/avif' };

function str(b: Buffer, from: number, len: number) {
  const s = b.subarray(from, from + len);
  const z = s.indexOf(0);
  return (z === -1 ? s : s.subarray(0, z)).toString('utf8');
}

/** The file's first bytes match its extension (ISO BMFF brand for MP4/AVIF, EBML for WebM, RIFF/WEBP). */
export function magicOk(ext: string, b: Buffer): boolean {
  const a = (x: number, y: number) => b.subarray(x, y).toString('latin1');
  if (b.length < 16) return false;
  if (ext === 'mp4') return a(4, 8) === 'ftyp' && !/^avi[fs]$/.test(a(8, 12));
  if (ext === 'avif') return a(4, 8) === 'ftyp' && /^avi[fs]$/.test(a(8, 12));
  if (ext === 'webm') return b.readUInt32BE(0) === 0x1a45dfa3;
  if (ext === 'webp') return a(0, 4) === 'RIFF' && a(8, 12) === 'WEBP';
  return false;
}

export function readShowcaseTar(tar: Buffer): { files: ShowcaseFile[]; skipped: Skipped[] } {
  const files: ShowcaseFile[] = [];
  const skipped: Skipped[] = [];
  let off = 0;
  while (off + 512 <= tar.length) {
    const h = tar.subarray(off, off + 512);
    if (h.every((x) => x === 0)) break; // end of archive
    const prefix = str(h, 345, 155);
    const raw = (prefix ? `${prefix}/` : '') + str(h, 0, 100);
    const size = parseInt(str(h, 124, 12).trim() || '0', 8);
    const type = String.fromCharCode(h[156] || 48);
    const start = off + 512;
    off = start + Math.ceil(size / 512) * 512;
    if (!Number.isFinite(size) || size < 0 || start + size > tar.length) break; // truncated: stop, keep what was read
    const name = raw.replace(/^\.\//, '');
    if (type !== '0') { skipped.push({ name, reason: 'not_a_file' }); continue; }
    if (!NAME.test(name)) { skipped.push({ name, reason: 'name' }); continue; }
    if (size < 64 || size > MAX_FILE) { skipped.push({ name, reason: 'size' }); continue; }
    const ext = name.split('.').pop()!;
    const bytes = tar.subarray(start, start + size);
    if (!magicOk(ext, bytes)) { skipped.push({ name, reason: 'type' }); continue; }
    files.push({ name, mime: MIME[ext], bytes: Buffer.from(bytes) });
  }
  return { files, skipped };
}
