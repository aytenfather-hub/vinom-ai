/**
 * i18n checks: (1) every namespace has identical key sets in en and ar, (2) no empty values,
 * (3) Arabic values that are identical to English (likely untranslated) are listed for review.
 *   node scripts/check-i18n.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('messages');
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v]]));
const allow = /^(VINOM|✦|[A-Z0-9 .:/×%+\-·{}#@&|,()✦]+|.*\{[a-z]+\}.*[A-Za-z]{0,3})$/; // brand, units, numbers, placeholders
let problems = 0;
const same = [];
for (const file of fs.readdirSync(path.join(dir, 'en'))) {
  const en = Object.fromEntries(flat(JSON.parse(fs.readFileSync(path.join(dir, 'en', file), 'utf8'))));
  const arPath = path.join(dir, 'ar', file);
  if (!fs.existsSync(arPath)) { console.log(`✗ missing ar/${file}`); problems++; continue; }
  const ar = Object.fromEntries(flat(JSON.parse(fs.readFileSync(arPath, 'utf8'))));
  for (const k of Object.keys(en)) if (!(k in ar)) { console.log(`✗ ar/${file}: missing ${k}`); problems++; }
  for (const k of Object.keys(ar)) if (!(k in en)) { console.log(`✗ en/${file}: missing ${k}`); problems++; }
  for (const [k, v] of Object.entries(ar)) {
    if (v === '' || v == null) { console.log(`✗ ar/${file}: empty ${k}`); problems++; }
    if (typeof v === 'string' && v === en[k] && /[a-z]{3,}/.test(v) && !allow.test(v)) same.push(`${file}:${k} = ${JSON.stringify(v).slice(0, 60)}`);
  }
}
if (same.length) console.log(`\n⚠ ${same.length} Arabic strings identical to English (review — brand/model names are fine):\n  ` + same.join('\n  '));
console.log(problems ? `\n${problems} problem(s)` : '\n✓ key parity OK');
process.exit(problems ? 1 : 0);
