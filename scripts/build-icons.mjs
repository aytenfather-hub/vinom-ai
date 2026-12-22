#!/usr/bin/env node
/**
 * Site icons from the official VINOM mark (app/icon.svg), so search engines and phones show the logo:
 *   public/favicon.ico (16, 32, 48 in one file), public/icon-{48,96,192,512}.png,
 *   public/apple-touch-icon.png (180, full square: iOS rounds it), public/icon-maskable-512.png (Android, safe zone).
 *   node scripts/build-icons.mjs   (run again only when the mark changes; the files are committed)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const svg = readFileSync('app/icon.svg', 'utf8');
const square = svg.replace(/rx="24"/, 'rx="0"'); // full bleed for iOS / maskable
const png = (src, size) => sharp(Buffer.from(src), { density: Math.max(72, Math.ceil((72 * size) / 100) * 2) }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

for (const s of [48, 96, 192, 512]) writeFileSync(`public/icon-${s}.png`, await png(svg, s));
writeFileSync('public/apple-touch-icon.png', await png(square, 180));
// maskable: the glyph inside the central 80% (Android crops to a circle or squircle)
const inner = await png(svg.replace(/<rect[^>]*\/>/, ''), 410);
writeFileSync('public/icon-maskable-512.png', await sharp({ create: { width: 512, height: 512, channels: 4, background: '#FF4A1C' } }).composite([{ input: inner, gravity: 'center' }]).png().toBuffer());

// ICO with PNG entries (supported by every current browser and by Google's favicon fetcher)
const sizes = [16, 32, 48];
const imgs = await Promise.all(sizes.map((s) => png(svg, s)));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((s, i) => {
  const e = 6 + 16 * i;
  header.writeUInt8(s, e); header.writeUInt8(s, e + 1); header.writeUInt8(0, e + 2); header.writeUInt8(0, e + 3);
  header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(imgs[i].length, e + 8); header.writeUInt32LE(offset, e + 12);
  offset += imgs[i].length;
});
writeFileSync('public/favicon.ico', Buffer.concat([header, ...imgs]));
console.log('icons written');
