// Generates styles/tokens.css from brand/tokens.json — the single source of truth.
// Run: node scripts/build-tokens.mjs  (also runs automatically before dev/build)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const t = JSON.parse(readFileSync(join(root, 'brand/tokens.json'), 'utf8'));

const dark = [], light = [];
for (const tok of t.color.tokens) {
  dark.push(`  --${tok.name}: ${tok.value.dark};`);
  light.push(`  --${tok.name}: ${tok.value.light};`);
}
for (const tok of t.shadow.tokens) {
  dark.push(`  --vn-${tok.name}: ${tok.value.dark};`);
  light.push(`  --vn-${tok.name}: ${tok.value.light};`);
}
const statics = [];
for (const tok of t.spacing.tokens) statics.push(`  --${tok.name}: ${tok.value};`);
for (const g of t.type.groups) for (const s of g.styles) {
  statics.push(`  --type-${s.name}-size: ${s.fontSize};`);
  statics.push(`  --type-${s.name}-lh: ${s.lineHeight};`);
  statics.push(`  --type-${s.name}-weight: ${s.fontWeight};`);
  if (s.letterSpacing) statics.push(`  --type-${s.name}-ls: ${s.letterSpacing};`);
}

// Tailwind v4 theme mapping (utilities like bg-ink, text-ember-ink, rounded-lg, shadow-ember)
const themeColors = t.color.tokens.map((tok) => `  --color-${tok.name}: var(--${tok.name});`);
const css = `/* AUTO-GENERATED from brand/tokens.json by scripts/build-tokens.mjs — do not edit by hand. */
:root, [data-theme='dark'] {
  color-scheme: dark;
${dark.join('\n')}
}
[data-theme='light'] {
  color-scheme: light;
${light.join('\n')}
}
:root {
${statics.join('\n')}
}
@theme inline {
  --color-*: initial;
  --color-transparent: transparent;
  --color-current: currentColor;
${themeColors.join('\n')}
${t.radius.tokens.map((r) => `  --${r.name}: ${r.value};`).join('\n')}
  --radius-full: 9999px;
${t.shadow.tokens.map((s) => `  --${s.name}: var(--vn-${s.name});`).join('\n')}
  --font-display: var(--font-unbounded), var(--font-alexandria), system-ui, sans-serif;
  --font-sans: var(--font-inter), var(--font-plex-arabic), system-ui, sans-serif;
  --font-ar-display: var(--font-alexandria), var(--font-unbounded), system-ui, sans-serif;
  --font-ar: var(--font-plex-arabic), var(--font-inter), system-ui, sans-serif;
  --font-mono: var(--font-jetbrains), ui-monospace, monospace;
}
`;
writeFileSync(join(root, 'styles/tokens.css'), css);
console.log('tokens.css generated:', t.color.tokens.length, 'colors');
