// Showcase manifests (T5): scan a renditions folder (renditions.sh output) and fill the `v2` / `hq` entries of
// config/tool-media.json, config/hero-wall.json and config/real-media-hq.json. A size counts only when every
// format of it exists (mp4 + av1 webm for video, webp + avif for posters), so the page never asks for a missing file.
// Usage: node scripts/showcase/manifest.mjs <renditions-dir>
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
const files = new Set(fs.readdirSync(dir));
const nums = (re) => [...files].map((f) => f.match(re)?.[1]).filter(Boolean).map(Number);
function item(name) {
  const esc = name.replace(/[-]/g, '\\-');
  const video = [...new Set(nums(new RegExp(`^${esc}-(\\d+)\\.mp4$`)))].filter((s) => files.has(`${name}-${s}-av1.webm`)).sort((a, b) => a - b);
  const poster = [...new Set(nums(new RegExp(`^${esc}-poster-(\\d+)\\.webp$`)))].filter((w) => files.has(`${name}-poster-${w}.avif`)).sort((a, b) => a - b);
  if (!poster.length) return null;
  return video.length ? { name, video, poster } : { name, poster };
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, 'config', f), 'utf8'));
const write = (f, v) => fs.writeFileSync(path.join(root, 'config', f), JSON.stringify(v, null, 2) + '\n');
const missing = [];
const need = (name) => { const it = item(name); if (!it) missing.push(name); return it; };

const tools = read('tool-media.json');
for (const slug of Object.keys(tools)) { const it = need(`tool-${slug}`); if (it?.video) tools[slug].v2 = it; }
write('tool-media.json', tools);

const wall = read('hero-wall.json');
const hq = {};
for (const key of wall.posters) {
  const p = key.match(/wall-(p\d+)-s\.webp$/)?.[1];
  const clip = wall.videos[key]?.match(/wall-(\d+)-s\.mp4$/)?.[1];
  const it = need(clip ? `wall-${clip}` : `wall-${p}`);
  if (it && (!clip || it.video)) hq[key] = it;
}
wall.hq = hq;
write('hero-wall.json', wall);

const real = read('real-media.json');
const out = {};
for (const src of Object.keys(real)) {
  let m = src.match(/^\/samples\/images\/(img-\d+)\.jpg$/);
  if (m) { const it = need(m[1]); if (it) out[src] = it; continue; }
  m = src.match(/^\/samples\/videos\/(vid-\d+)\.(jpg|mp4)$/);
  if (m) { const it = need(m[1]); if (it && (m[2] === 'jpg' || it.video)) out[src] = m[2] === 'jpg' ? { name: it.name, poster: it.poster } : it; }
}
write('real-media-hq.json', out);
console.log(JSON.stringify({ tools: Object.values(tools).filter((t) => t.v2).length, wall: Object.keys(hq).length, real: Object.keys(out).length, missing }));
