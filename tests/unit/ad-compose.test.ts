import { describe, expect, it } from 'vitest';
import { concatList, endCardArgs, finalArgs, fitMode, frameSize, pushIn, shotArgs, shotLength, totalLength } from '@/lib/server/compose/ad-args';
import { parseProbe } from '@/lib/server/compose/ffmpeg';

describe('product-ad compose arguments', () => {
  it('frames are 1080 on the short side and even', () => {
    expect(frameSize('9:16')).toEqual({ w: 1080, h: 1920 });
    expect(frameSize('16:9')).toEqual({ w: 1920, h: 1080 });
    expect(frameSize('1:1')).toEqual({ w: 1080, h: 1080 });
  });
  it('crops close shapes, blur-fills far ones', () => {
    expect(fitMode(1080, 1920, '9:16')).toBe('cover');
    expect(fitMode(1080, 1920, '16:9')).toBe('blur');
    expect(fitMode(1080, 1920, '1:1')).toBe('blur');
    expect(fitMode(1440, 1080, '1:1')).toBe('cover');
  });
  it('trims to the given window, clamped', () => {
    expect(shotLength(0.3, 3.3)).toBe(3);
    expect(shotLength(2, 2.1)).toBe(1);
    expect(shotLength(0, 30)).toBe(6);
  });
  it('the Fruit Box timing: 19.5 s of shots + 2.8 s end card', () => {
    const t = [[0.3, 3.3], [0.5, 3.1], [0.8, 3.4], [0.6, 3.2], [0.8, 3.4], [0.8, 3.4], [0.5, 4.0]].map(([from, to]) => ({ from, to }));
    expect(totalLength(t, true)).toBeCloseTo(22.3, 5);
    expect(totalLength(t, false)).toBeCloseTo(19.5, 5);
  });
  it('a shot: trim, 30 fps, push-in, white flash; first shot fades from black', () => {
    const a = shotArgs({ file: '/t/s.mp4', from: 0.5, to: 3.1, srcW: 1080, srcH: 1920 }, '9:16', '/t/o.mp4');
    const fc = a[a.indexOf('-filter_complex') + 1];
    expect(fc).toContain('trim=start=0.5:duration=2.6');
    expect(fc).toContain('fps=30');
    expect(fc).toContain('perspective=');
    expect(fc).toContain('color=white');
    expect(a).toContain('libx264');
    expect(a[a.indexOf('-frames:v') + 1]).toBe('78');
    const first = shotArgs({ file: '/t/s.mp4', from: 0, to: 3, srcW: 1080, srcH: 1920, first: true }, '9:16', '/t/o.mp4');
    expect(first[first.indexOf('-filter_complex') + 1]).toContain('color=black');
  });
  it('watermark adds the mark input and an overlay', () => {
    const a = shotArgs({ file: '/t/s.mp4', from: 0, to: 3, srcW: 1080, srcH: 1920 }, '16:9', '/t/o.mp4', '/t/mark.png');
    expect(a.filter((x) => x === '-i')).toHaveLength(2);
    expect(a[a.indexOf('-filter_complex') + 1]).toContain('overlay=W-w-');
  });
  it('push-in reaches exactly +5% and holds', () => {
    expect(pushIn(90)).toContain('(1+0.05*min(in\\,90)/90)');
  });
  it('end card is 2.8 s and fades in', () => {
    const a = endCardArgs('/t/e.png', 1080, 1920, '9:16', '/t/e.mp4');
    expect(a[a.indexOf('-frames:v') + 1]).toBe('84');
    expect(a[a.indexOf('-filter_complex') + 1]).toContain('fade=t=in');
  });
  it('final: copy video, AAC music cut to length with a 1 s fade-out; silence without music', () => {
    const a = finalArgs('/t/l.txt', '/t/m.mp3', 22.3, '/t/ad.mp4');
    const fc = a[a.indexOf('-filter_complex') + 1];
    expect(fc).toContain('atrim=0:22.3');
    expect(fc).toContain('afade=t=out:st=21.3:d=1');
    expect(a).toEqual(expect.arrayContaining(['-c:v', 'copy', '-c:a', 'aac', '+faststart']));
    expect(finalArgs('/t/l.txt', null, 10, '/t/ad.mp4').join(' ')).toContain('anullsrc');
  });
  it('concat list quotes paths', () => {
    expect(concatList(["/t/a'b.mp4"])).toBe("file '/t/a'\\''b.mp4'\n");
  });
  it('reads size and length from the ffmpeg banner', () => {
    const t = '  Duration: 00:00:05.04, start: 0.000000, bitrate: 11380 kb/s\n    Stream #0:0(und): Video: h264 (High) (avc1 / 0x31637661), yuv420p, 1080x1920 [SAR 1:1 DAR 9:16], 11366 kb/s, 24 fps';
    expect(parseProbe(t)).toEqual({ w: 1080, h: 1920, sec: 5.04, audio: false });
    expect(parseProbe('    Stream #0:0: Video: png, rgba(pc), 1080x1920, 25 tbr')).toMatchObject({ w: 1080, h: 1920 });
  });
});
