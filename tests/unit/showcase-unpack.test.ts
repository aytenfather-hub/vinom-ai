import { describe, expect, it } from 'vitest';
import { magicOk, readShowcaseTar } from '@/lib/server/showcase-unpack';

function entry(name: string, body: Buffer, type = '0') {
  const h = Buffer.alloc(512);
  h.write(name, 0, 'utf8');
  h.write('0000644\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116);
  h.write(body.length.toString(8).padStart(11, '0') + '\0', 124);
  h.write('00000000000\0', 136);
  h.write(type, 156);
  h.write('ustar\0' + '00', 257);
  h.fill(' ', 148, 156);
  let sum = 0; for (const b of h) sum += b;
  h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
  const pad = Buffer.alloc((512 - (body.length % 512)) % 512);
  return Buffer.concat([h, body, pad]);
}
const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(100)]);
const avif = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypavif'), Buffer.alloc(100)]);
const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(100)]);
const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(100)]);

describe('showcase tar unpack', () => {
  it('keeps only flat, typed, matching files', () => {
    const tar = Buffer.concat([
      entry('vid-01-1080.mp4', mp4),
      entry('vid-01-1080-av1.webm', webm),
      entry('vid-01-poster-960.webp', webp),
      entry('vid-01-poster-960.avif', avif),
      entry('../evil.mp4', mp4),
      entry('dir/inside.mp4', mp4),
      entry('Upper.mp4', mp4),
      entry('fake.webp', mp4),
      entry('fake.avif', mp4),
      entry('script.js', Buffer.from('x'.repeat(100))),
      entry('link.mp4', Buffer.alloc(0), '2'),
      Buffer.alloc(1024),
    ]);
    const { files, skipped } = readShowcaseTar(tar);
    expect(files.map((f) => [f.name, f.mime])).toEqual([
      ['vid-01-1080.mp4', 'video/mp4'], ['vid-01-1080-av1.webm', 'video/webm'],
      ['vid-01-poster-960.webp', 'image/webp'], ['vid-01-poster-960.avif', 'image/avif'],
    ]);
    expect(skipped.map((s) => s.reason)).toEqual(['name', 'name', 'name', 'type', 'type', 'name', 'not_a_file']);
  });

  it('stops cleanly on a truncated archive', () => {
    const t = entry('a-1.mp4', mp4);
    expect(readShowcaseTar(t.subarray(0, 600)).files).toEqual([]);
  });

  it('checks magic bytes per extension', () => {
    expect(magicOk('mp4', mp4)).toBe(true);
    expect(magicOk('mp4', avif)).toBe(false);
    expect(magicOk('avif', avif)).toBe(true);
    expect(magicOk('webm', webm)).toBe(true);
    expect(magicOk('webp', webp)).toBe(true);
    expect(magicOk('webp', Buffer.alloc(4))).toBe(false);
  });
});
