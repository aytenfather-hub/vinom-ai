import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { applyWatermark, markBox } from '@/lib/server/gen/watermark';
import { sniff } from '@/lib/server/media/sniff';

const fx = (n: string) => new Uint8Array(readFileSync(`tests/fixtures/${n}`));
const hasFfmpeg = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();

describe('free-plan watermark', () => {
  it('sizes the mark to the frame, small but readable', () => {
    const v = markBox(1080, 1920);
    expect(v.w).toBeGreaterThan(150);
    expect(v.w).toBeLessThan(1080 * 0.3);
    expect(markBox(256, 256).w).toBeGreaterThanOrEqual(56);
  });

  it('burns the mark into the bottom corner of an image and keeps size and format', async () => {
    const src = fx('start916.jpg');
    const { bytes, applied } = await applyWatermark('image', src);
    expect(applied).toBe(true);
    const s = sniff(bytes)!;
    expect(s.mime).toBe('image/jpeg');
    expect([s.width, s.height]).toEqual([1080, 1920]);
    // corner pixels changed, top-left untouched
    const raw = async (b: Uint8Array, left: number, top: number) => (await sharp(Buffer.from(b)).extract({ left, top, width: 40, height: 20 }).raw().toBuffer());
    const { w, h, margin } = markBox(1080, 1920);
    const diff = (a: Buffer, b: Buffer) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length;
    expect(diff(await raw(src, 1080 - margin - w + 5, 1920 - margin - h + 5), await raw(bytes, 1080 - margin - w + 5, 1920 - margin - h + 5))).toBeGreaterThan(5);
    expect(diff(await raw(src, 0, 0), await raw(bytes, 0, 0))).toBeLessThan(3);
  });

  it('leaves audio untouched', async () => {
    const b = new Uint8Array([1, 2, 3]);
    expect(await applyWatermark('audio', b)).toEqual({ bytes: b, applied: false });
  });

  it.skipIf(!hasFfmpeg)('burns the mark into a video with ffmpeg and keeps it a playable mp4', async () => {
    const src = fx('v916.mp4');
    const s0 = sniff(src)!;
    const { bytes, applied } = await applyWatermark('video', src, { width: s0.width, height: s0.height });
    expect(applied).toBe(true);
    const s = sniff(bytes)!;
    expect(s.kind).toBe('video');
    expect([s.width, s.height]).toEqual([s0.width, s0.height]);
  }, 60_000);

  it('never loses a result: broken input comes back as is', async () => {
    const bad = new Uint8Array(64);
    expect(await applyWatermark('image', bad)).toEqual({ bytes: bad, applied: false });
  });
});

import { watermarkArgs } from '@/lib/server/gen/watermark';
describe('video watermark encode fits the host memory cap', () => {
  it('caps x264 and filter threads and shortens the lookahead', () => {
    const a = watermarkArgs('in.mp4', 'mark.png', 'out.mp4', 12);
    expect(a[a.indexOf('-threads') + 1]).toBe('2');
    expect(a[a.indexOf('-filter_threads') + 1]).toBe('2');
    expect(a[a.indexOf('-x264-params') + 1]).toBe('rc-lookahead=10');
    expect(a).toContain('overlay=W-w-12:H-h-12');
    expect(a.indexOf('-filter_threads')).toBeLessThan(a.indexOf('-i'));
  });
});
