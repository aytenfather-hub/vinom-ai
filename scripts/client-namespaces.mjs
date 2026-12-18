// Walks the import graph from each route group and lists the i18n namespaces used by CLIENT code
// (files at or below a 'use client' boundary). Output: config/client-namespaces.json — consumed by
// the layouts to send only the needed messages to the browser.
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const exts = ['.tsx', '.ts', '.mjs', '.js'];
function resolve(from, spec) {
  let base;
  if (spec.startsWith('@/')) base = path.join(root, spec.slice(2));
  else if (spec.startsWith('.')) base = path.resolve(path.dirname(from), spec);
  else return null;
  for (const c of [base, ...exts.map((e) => base + e), ...exts.map((e) => path.join(base, 'index' + e))]) if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  return null;
}
function walk(file, client, seen, out) {
  const key = file + '|' + client;
  if (seen.has(key)) return;
  seen.add(key);
  const src = fs.readFileSync(file, 'utf8');
  const isClient = client || /^\s*['"]use client['"]/.test(src);
  if (isClient) for (const m of src.matchAll(/useTranslations\(\s*['"]([\w-]+)/g)) out.add(m[1]);
  for (const m of src.matchAll(/(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    const r = resolve(file, m[1] || m[2]);
    if (r && !r.endsWith('.json')) walk(r, isClient, seen, out);
  }
}
function entries(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...entries(p));
    else if (/^(page|layout|template|error|not-found|loading|global-error)\.tsx$/.test(e.name)) out.push(p);
  }
  return out;
}
const L = path.join(root, 'app/[locale]');
const groups = {
  base: [path.join(L, 'layout.tsx'), path.join(L, 'not-found.tsx'), path.join(L, 'error.tsx'), path.join(root, 'app/global-error.tsx')].filter(fs.existsSync),
  marketing: entries(path.join(L, '(marketing)')),
  auth: entries(path.join(L, '(auth)')),
  app: entries(path.join(L, 'app')),
  admin: entries(path.join(L, 'admin')),
  dev: entries(path.join(L, 'dev')),
  rest: entries(path.join(L, '[...rest]')),
};
const result = {};
for (const [g, files] of Object.entries(groups)) {
  const out = new Set();
  const seen = new Set();
  for (const f of files) walk(f, false, seen, out);
  result[g] = [...out].sort();
}
fs.writeFileSync('config/client-namespaces.json', JSON.stringify(result, null, 2) + '\n');
for (const [g, n] of Object.entries(result)) console.log(g.padEnd(10), n.length, n.join(' '));
