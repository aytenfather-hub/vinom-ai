import { describe, expect, it } from 'vitest';
import { heightCap, pickSize, posterSrcSet, videoSources } from '@/lib/showcase';

describe('showcase renditions', () => {
  const heights = [720, 1080, 2160];

  it('picks the smallest size that is still sharp for the tile', () => {
    expect(pickSize(heights, 300, 2)).toBe(720); // 600 device px
    expect(pickSize(heights, 450, 2)).toBe(1080); // 900 device px
    expect(pickSize(heights, 1000, 2)).toBe(2160);
    expect(pickSize(heights, 4000, 2)).toBe(2160); // nothing bigger: the largest
  });

  it('caps DPR at 2 and respects the network/device cap', () => {
    expect(pickSize(heights, 500, 3)).toBe(1080); // 3× counts as 2× → 1000
    expect(pickSize(heights, 1000, 2, 1080)).toBe(1080);
    expect(pickSize(heights, 1000, 2, 720)).toBe(720);
    expect(pickSize(heights, 100, 1, 480)).toBe(720); // cap below every size → the smallest
  });

  it('caps on data saver, slow networks and low-memory devices', () => {
    expect(heightCap({})).toBe(Infinity);
    expect(heightCap({ saveData: true })).toBe(720);
    expect(heightCap({ effectiveType: '3g' })).toBe(720);
    expect(heightCap({ deviceMemory: 2 })).toBe(1080);
    // phones ≤ 720p, desktops ≤ 1080p, 4K only for a large screen on a fast connection
    expect(heightCap({ viewportW: 390, screenPx: 2532 })).toBe(720);
    expect(heightCap({ viewportW: 1440, screenPx: 1920, effectiveType: '4g', downlink: 10 })).toBe(1080);
    expect(heightCap({ viewportW: 2560, screenPx: 5120, effectiveType: '4g', downlink: 10 })).toBe(Infinity);
    expect(heightCap({ viewportW: 2560, screenPx: 5120, effectiveType: '4g', downlink: 3 })).toBe(1080);
  });

  it('lists AV1 before H.264 with codec strings, and every poster width', () => {
    const s = videoSources({ name: 'vid-01', video: heights, poster: [480, 960] }, 2160);
    expect(s.map((x) => x.type.split(';')[0])).toEqual(['video/webm', 'video/mp4']);
    expect(s[0].src).toMatch(/v2\/vid-01-2160-av1\.webm$/);
    expect(s[1].src).toMatch(/v2\/vid-01-2160\.mp4$/);
    expect(s[1].type).toContain("avc1.640033");
    expect(videoSources({ name: "x", video: [720], poster: [] }, 720)[0].type).toContain("av01.0.05M.08");
    expect(posterSrcSet({ name: 'img-01', poster: [960, 480] }, 'avif')).toMatch(/img-01-poster-480\.avif 480w, .*img-01-poster-960\.avif 960w$/);
  });
});
