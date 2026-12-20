import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { AI_DESCRIPTION, DIGITAL_SOURCE_TYPE, formatOf, labelAiOutput, mergeXmp } from '@/lib/server/media/provenance';
import { mp4Info, sniff } from '@/lib/server/media/sniff';

const uploads: { path: string; bytes: Uint8Array }[] = [];
vi.mock('@/lib/supabase/admin', () => ({
  createServiceClient: () => ({ storage: { from: () => ({ upload: async (path: string, bytes: Uint8Array) => { uploads.push({ path, bytes }); return { error: null }; } }) } }),
}));
const { storeFile } = await import('@/lib/server/gen/storage');

const PROVIDER_XMP = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:CreatorTool="ProviderTool"/></rdf:RDF></x:xmpmeta>';
const base = () => sharp({ create: { width: 64, height: 48, channels: 4, background: { r: 200, g: 30, b: 90, alpha: 0.6 } } });
const exif = { IFD0: { Copyright: 'Provider X' } };

async function check(input: Buffer) {
  const r = labelAiOutput(new Uint8Array(input));
  const out = Buffer.from(r.bytes);
  const [before, after, m0, m] = await Promise.all([sharp(input).raw().toBuffer(), sharp(out).raw().toBuffer(), sharp(input).metadata(), sharp(out).metadata()]);
  return { r, out, before, after, m0, m, xmp: m.xmp?.toString('utf8') ?? '' };
}

describe('AI provenance label (XMP, no re-encode)', () => {
  it('PNG: adds DigitalSourceType, pixels unchanged, EXIF kept', async () => {
    const png = await base().png().withExif(exif).toBuffer();
    const c = await check(png);
    expect(c.r).toMatchObject({ labelled: true, format: 'png' });
    expect(c.xmp).toContain(`Iptc4xmpExt:DigitalSourceType="${DIGITAL_SOURCE_TYPE}"`);
    expect(c.xmp).toContain(AI_DESCRIPTION);
    expect(c.after.equals(c.before)).toBe(true);
    expect(c.m.exif?.equals(c.m0.exif!)).toBe(true);
    expect(c.m.hasAlpha).toBe(true);
  });

  it('JPEG: adds DigitalSourceType, pixels and all original bytes unchanged, EXIF kept', async () => {
    const jpg = await base().flatten().jpeg({ quality: 80 }).withExif(exif).toBuffer();
    const c = await check(jpg);
    expect(c.r).toMatchObject({ labelled: true, format: 'jpeg' });
    expect(c.xmp).toContain(DIGITAL_SOURCE_TYPE);
    expect(c.after.equals(c.before)).toBe(true);
    expect(c.m.exif?.equals(c.m0.exif!)).toBe(true);
    // nothing was re-encoded: the output is exactly the input plus one APP1 XMP segment
    const at = c.out.indexOf('http://ns.adobe.com/xap/1.0/\0') - 4;
    const segLen = 2 + c.out.readUInt16BE(at + 2);
    expect(c.out.length).toBe(jpg.length + segLen);
    expect(Buffer.concat([c.out.subarray(0, at), c.out.subarray(at + segLen)]).equals(jpg)).toBe(true);
  });

  it('keeps the provider XMP and merges ours into it (PNG and JPEG)', async () => {
    for (const input of [await base().png().withXmp(PROVIDER_XMP).toBuffer(), await base().flatten().jpeg().withXmp(PROVIDER_XMP).toBuffer()]) {
      const c = await check(input);
      expect(c.r.labelled).toBe(true);
      expect(c.xmp).toContain('xmp:CreatorTool="ProviderTool"');
      expect(c.xmp).toContain(DIGITAL_SOURCE_TYPE);
      expect(c.after.equals(c.before)).toBe(true);
    }
  });

  it('WebP (lossy, lossless with alpha, provider fixture): labelled, pixels unchanged', async () => {
    const inputs = [await base().flatten().webp({ quality: 80 }).toBuffer(), await base().webp({ lossless: true }).toBuffer(), await base().webp({ quality: 70 }).toBuffer(), readFileSync('tests/fixtures/i11.webp')];
    for (const input of inputs) {
      const c = await check(input);
      expect(c.r).toMatchObject({ labelled: true, format: 'webp' });
      expect(c.xmp).toContain(DIGITAL_SOURCE_TYPE);
      expect(c.after.equals(c.before)).toBe(true);
      expect(c.m.hasAlpha).toBe(c.m0.hasAlpha);
      expect(sniff(c.r.bytes)?.mime).toBe('image/webp');
    }
  });

  it('is idempotent: a labelled file is not labelled twice', async () => {
    const once = labelAiOutput(new Uint8Array(await base().png().toBuffer())).bytes;
    const twice = labelAiOutput(once);
    expect(twice).toMatchObject({ labelled: false, reason: 'already_labelled' });
    expect(twice.bytes).toBe(once);
  });

  it('leaves a file with a C2PA manifest byte-for-byte unchanged', async () => {
    const png = await base().png().toBuffer();
    // a fake caBX chunk carrying a JUMBF "c2pa" box is enough to mark the file as signed
    const fake = Buffer.concat([png.subarray(0, png.length - 12), Buffer.from('0000000c63614258', 'hex'), Buffer.from('jumbc2pa'), Buffer.alloc(4), png.subarray(png.length - 12)]);
    const r = labelAiOutput(new Uint8Array(fake));
    expect(r).toMatchObject({ labelled: false, reason: 'c2pa' });
    expect(Buffer.from(r.bytes).equals(fake)).toBe(true);
  });

  it('MP4: appends an XMP uuid box; the movie still parses the same', () => {
    const mp4 = new Uint8Array(readFileSync('tests/fixtures/v11.mp4'));
    const r = labelAiOutput(mp4);
    expect(r).toMatchObject({ labelled: true, format: 'mp4' });
    expect(Buffer.from(r.bytes.subarray(0, mp4.length)).equals(Buffer.from(mp4))).toBe(true);
    expect(Buffer.from(r.bytes).toString('latin1')).toContain(DIGITAL_SOURCE_TYPE);
    expect(mp4Info(r.bytes)).toEqual(mp4Info(mp4));
    expect(labelAiOutput(r.bytes).reason).toBe('has_xmp');
  });

  it('MP3 and WAV: ID3 TXXX/COMM and LIST/INFO comment, audio bytes kept at the end', () => {
    const frame = new Uint8Array([0xff, 0xfb, 0x90, 0x64, ...new Array(413).fill(0)]);
    const mp3 = labelAiOutput(frame);
    expect(mp3).toMatchObject({ labelled: true, format: 'mp3' });
    expect(Buffer.from(mp3.bytes.subarray(mp3.bytes.length - frame.length)).equals(Buffer.from(frame))).toBe(true);
    expect(Buffer.from(mp3.bytes).toString('latin1')).toContain(AI_DESCRIPTION);
    const relabel = labelAiOutput(mp3.bytes);
    expect(relabel.reason).toBe('already_labelled');

    const pcm = Buffer.alloc(400, 7);
    const fmt = Buffer.from('fmt ' + '\x10\x00\x00\x00', 'latin1');
    const fmtBody = Buffer.from([1, 0, 1, 0, 0x40, 0x1f, 0, 0, 0x80, 0x3e, 0, 0, 2, 0, 16, 0]);
    const data = Buffer.concat([Buffer.from('data', 'latin1'), Buffer.from([pcm.length & 255, pcm.length >> 8, 0, 0]), pcm]);
    const body = Buffer.concat([Buffer.from('WAVE', 'latin1'), fmt, fmtBody, data]);
    const size = Buffer.alloc(4); size.writeUInt32LE(body.length);
    const wav = new Uint8Array(Buffer.concat([Buffer.from('RIFF', 'latin1'), size, body]));
    const w = labelAiOutput(wav);
    expect(w).toMatchObject({ labelled: true, format: 'wav' });
    expect(Buffer.from(w.bytes).readUInt32LE(4) + 8).toBe(w.bytes.length);
    expect(Buffer.from(w.bytes.subarray(12, wav.length)).equals(Buffer.from(wav.subarray(12)))).toBe(true);
  });

  it('decoders still read labelled MP4 and MP3 files (ffmpeg, when installed)', () => {
    const ffmpeg = 'ffmpeg';
    try { execFileSync(ffmpeg, ['-version'], { stdio: 'ignore' }); } catch { return; }
    const dir = mkdtempSync(join(tmpdir(), 'prov-'));
    try {
      writeFileSync(join(dir, 'a.mp4'), labelAiOutput(new Uint8Array(readFileSync('tests/fixtures/v11.mp4'))).bytes);
      execFileSync(ffmpeg, ['-v', 'error', '-i', join(dir, 'a.mp4'), '-f', 'null', '-'], { stdio: 'pipe' });
      execFileSync(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=d=0.3', '-c:a', 'libmp3lame', join(dir, 'b.mp3')], { stdio: 'pipe' });
      const lab = labelAiOutput(new Uint8Array(readFileSync(join(dir, 'b.mp3'))));
      expect(lab.labelled).toBe(true);
      writeFileSync(join(dir, 'c.mp3'), lab.bytes);
      const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format_tags', '-of', 'json', join(dir, 'c.mp3')]).toString();
      expect(probe).toContain('trainedAlgorithmicMedia');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('unknown formats and garbage are returned unchanged', () => {
    const junk = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(formatOf(junk)).toBe('unknown');
    expect(labelAiOutput(junk)).toMatchObject({ labelled: false, bytes: junk });
    const truncatedPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
    expect(labelAiOutput(truncatedPng).labelled).toBe(false);
  });

  it('mergeXmp keeps a provider DigitalSourceType instead of repeating it', () => {
    const x = PROVIDER_XMP.replace('xmp:CreatorTool="ProviderTool"', `xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" Iptc4xmpExt:DigitalSourceType="${DIGITAL_SOURCE_TYPE.replace('trained', 'compositeWithTrained')}"`);
    const merged = mergeXmp(x)!;
    expect(merged.match(/DigitalSourceType=/g)).toHaveLength(1);
    expect(merged).toContain(AI_DESCRIPTION);
  });

  it('storeFile (every generation output) uploads the labelled bytes', async () => {
    const png = await base().png().toBuffer();
    const a = await storeFile('u1', 'g1', 0, new Uint8Array(png), 'image');
    expect(uploads.at(-1)!.path).toBe('u1/g1/0.png');
    expect(Buffer.from(uploads.at(-1)!.bytes).toString('utf8')).toContain(DIGITAL_SOURCE_TYPE);
    expect(a.sizeBytes).toBe(uploads.at(-1)!.bytes.byteLength);
    expect(a).toMatchObject({ kind: 'image', mime: 'image/png', width: 64, height: 48 });
  });
});
