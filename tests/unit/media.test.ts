import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mp4Info, sniff } from '@/lib/server/media/sniff';

const fx = (n: string) => new Uint8Array(readFileSync(join(__dirname, '..', 'fixtures', n)));

describe('video size from the file itself', () => {
  it.each([
    ['v916.mp4', 360, 640],
    ['v916fs.mp4', 360, 640], // moov before the data (faststart)
    ['v11.mp4', 480, 480],
    ['v169.mp4', 640, 360],
  ])('%s → %i×%i', (name, w, h) => {
    const b = fx(name);
    expect(sniff(b)).toMatchObject({ kind: 'video', mime: 'video/mp4', width: w, height: h });
    expect(mp4Info(b).durationSec).toBeCloseTo(2, 0);
  });

  it.each([
    ['i916.webp', 576, 1024],
    ['i11.webp', 512, 512],
    ['i169.webp', 1024, 576],
  ])('%s → %i×%i', (name, w, h) => {
    expect(sniff(fx(name))).toMatchObject({ kind: 'image', width: w, height: h });
  });

  it('broken boxes never throw', () => {
    const b = fx('v916.mp4').slice(0, 64);
    expect(() => mp4Info(b)).not.toThrow();
    expect(mp4Info(new Uint8Array([0, 0, 0, 1, 0x6d, 0x6f, 0x6f, 0x76]))).toEqual({});
  });
});
