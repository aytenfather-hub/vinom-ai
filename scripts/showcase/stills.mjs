// Showcase stills (T5): one master image → <prefix>-<w>.webp and <prefix>-<w>.avif at every width up to the master's.
// Usage: node stills.mjs <master.png|webp|jpg> <out-prefix>
import sharp from 'sharp';

const [src, prefix] = process.argv.slice(2);
const WIDTHS = [480, 960, 1920, 3840];
const meta = await sharp(src).metadata();
const widths = WIDTHS.filter((w) => w <= meta.width);
if (!widths.includes(meta.width) && meta.width > widths[widths.length - 1] * 1.15) widths.push(meta.width);
for (const w of widths) {
  const img = sharp(src).resize({ width: w, kernel: 'lanczos3' });
  await img.clone().webp({ quality: 84, effort: 5 }).toFile(`${prefix}-${w}.webp`);
  // effort is encoder time, not quality: the 2K/4K widths use a faster setting at the same quality
  await img.clone().avif({ quality: 58, effort: w >= 1920 ? 3 : 5 }).toFile(`${prefix}-${w}.avif`);
}
console.log(JSON.stringify({ src, width: meta.width, height: meta.height, widths }));
