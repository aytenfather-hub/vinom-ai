// Generates tiny brand Lottie animations into public/lottie/ (authored as code — no third-party files).
import { writeFileSync } from 'node:fs';

const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, 1];
const EMBER = hex('#FF4A1C'), SUCCESS = hex('#3BE0A0'), DANGER = hex('#FF8FA8'), MUTED = hex('#A39DAE');
const ez = { i: { x: [0.2], y: [1] }, o: { x: [0.8], y: [0] } };
const ez3 = { i: { x: [0.2, 0.2, 0.2], y: [1, 1, 1] }, o: { x: [0.8, 0.8, 0.8], y: [0, 0, 0] } };
const st = (v) => ({ a: 0, k: v });
const kf = (frames, dims = 1) => ({ a: 1, k: frames.map(([t, s], idx) => (idx < frames.length - 1 ? { t, s: Array.isArray(s) ? s : [s], ...(dims === 3 ? ez3 : ez) } : { t, s: Array.isArray(s) ? s : [s] })) });
const tr = (o = {}) => ({ ty: 'tr', p: st([0, 0]), a: st([0, 0]), s: st([100, 100]), r: st(0), o: st(100), ...o });

// spark path centered at 0,0 (from brand glyph: center 80,22, radius 11)
const sparkShape = (scale = 1) => {
  const S = (x, y) => [(x - 80) * scale, (y - 22) * scale];
  const v = [S(80, 11), S(91, 22), S(80, 33), S(69, 22)];
  // out/in tangents relative to vertices
  const o = [[0.968 * scale, 8.58 * scale], [-8.58 * scale, 0.968 * scale], [-0.968 * scale, -8.58 * scale], [8.58 * scale, -0.968 * scale]];
  const i = [[-0.968 * scale, 8.58 * scale], [8.58 * scale, 0.968 * scale], [0.968 * scale, -8.58 * scale], [-8.58 * scale, -0.968 * scale]];
  return { ty: 'sh', ks: st({ i, o, v, c: true }) };
};
const layer = (ind, name, shapes, ks, op) => ({ ddd: 0, ind, ty: 4, nm: name, sr: 1, ks: { o: st(100), r: st(0), p: st([50, 50, 0]), a: st([0, 0, 0]), s: st([100, 100, 100]), ...ks }, ao: 0, shapes, ip: 0, op, st: 0, bm: 0 });
const comp = (name, op, layers) => ({ v: '5.7.4', fr: 60, ip: 0, op, w: 100, h: 100, nm: name, ddd: 0, assets: [], layers });
const fill = (c) => ({ ty: 'fl', c: st(c), o: st(100), r: 1 });
const stroke = (c, w) => ({ ty: 'st', c: st(c), o: st(100), w: st(w), lc: 2, lj: 2 });
const trim = (frames) => ({ ty: 'tm', s: st(0), e: kf(frames), o: st(0), m: 1 });

// 1. spark — breathe + quarter turn (empty states / credits)
writeFileSync('public/lottie/spark.json', JSON.stringify(comp('spark', 120, [
  layer(1, 'spark', [{ ty: 'gr', it: [sparkShape(2.6), fill(EMBER), tr()] }], {
    r: kf([[0, 0], [60, 90], [120, 90]]),
    s: kf([[0, [80, 80, 100]], [30, [108, 108, 100]], [60, [92, 92, 100]], [120, [80, 80, 100]]], 3),
    o: kf([[0, 70], [30, 100], [120, 70]]),
  }, 120),
])));

// 2. loading — three sparks orbiting
const orbit = [0, 1, 2].map((k) => layer(k + 1, `s${k}`, [{ ty: 'gr', it: [sparkShape(1.1), fill(k === 0 ? EMBER : MUTED), tr({ p: st([0, -26]) })] }], {
  r: kf([[0, k * 120], [90, k * 120 + 360]]),
  s: kf([[0, [100, 100, 100]], [45, [70, 70, 100]], [90, [100, 100, 100]]], 3),
}, 90));
writeFileSync('public/lottie/loading.json', JSON.stringify(comp('loading', 90, orbit)));

// 3. success — ring draw + check draw
const ring = { ty: 'el', p: st([0, 0]), s: st([64, 64]) };
const check = { ty: 'sh', ks: st({ i: [[0, 0], [0, 0], [0, 0]], o: [[0, 0], [0, 0], [0, 0]], v: [[-14, 1], [-4, 11], [15, -10]], c: false }) };
writeFileSync('public/lottie/success.json', JSON.stringify(comp('success', 70, [
  layer(1, 'check', [{ ty: 'gr', it: [check, stroke(SUCCESS, 6), trim([[18, 0], [42, 100], [70, 100]]), tr()] }], {}, 70),
  layer(2, 'ring', [{ ty: 'gr', it: [ring, stroke(SUCCESS, 5), trim([[0, 0], [24, 100], [70, 100]]), tr()] }], { s: kf([[0, [90, 90, 100]], [30, [100, 100, 100]], [70, [100, 100, 100]]], 3) }, 70),
])));

// 4. error — triangle + exclamation with a small shake
const tri = { ty: 'sh', ks: st({ i: [[0, 0], [0, 0], [0, 0]], o: [[0, 0], [0, 0], [0, 0]], v: [[0, -30], [30, 24], [-30, 24]], c: true }) };
const bar = { ty: 'rc', p: st([0, -4]), s: st([6, 22]), r: st(3) };
const dot = { ty: 'el', p: st([0, 14]), s: st([7, 7]) };
writeFileSync('public/lottie/error.json', JSON.stringify(comp('error', 60, [
  layer(1, 'mark', [{ ty: 'gr', it: [bar, dot, fill(DANGER), tr()] }], { r: kf([[0, 0], [8, -10], [16, 8], [24, -5], [32, 0], [60, 0]]) }, 60),
  layer(2, 'tri', [{ ty: 'gr', it: [tri, stroke(DANGER, 5), tr()] }], { r: kf([[0, 0], [8, -10], [16, 8], [24, -5], [32, 0], [60, 0]]) }, 60),
])));
console.log('lottie written');
