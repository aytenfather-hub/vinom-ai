// Walks the import graph from each route group and lists the i18n message paths used by CLIENT code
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

/**
 * The message paths one client file reads. For `const t = useTranslations('ns')` every call
 * t('a.b') / t.rich('a') / t.raw('a') / t.has('a') with a literal key gives 'ns.a.b'; a template key
 * t(`a.${x}`) gives its static prefix 'ns.a'. Any other use of `t` (dynamic key, passed to a helper)
 * keeps the whole 'ns' — never less than the component can ask for.
 */
function keysUsed(src) {
  const out = new Set();
  const decl = /(?:const|let|var)\s+(\w+)\s*=\s*useTranslations\(\s*['"]([\w.-]+)['"]\s*\)/g;
  const bound = new Set();
  for (const m of src.matchAll(decl)) {
    const [, v, ns] = m;
    bound.add(m.index);
    const callRe = new RegExp(`(^|[^\\w.$])${v}(?:\\.(rich|raw|has|markup))?\\(\\s*`, 'g');
    const anyRe = new RegExp(`(^|[^\\w.$'"\`])${v}(?![\\w$])`, 'g');
    let whole = false;
    const callAt = new Set();
    for (const c of src.matchAll(callRe)) {
      const at = c.index + c[1].length;
      callAt.add(at);
      const i = c.index + c[0].length;
      const q = src[i];
      if (q === "'" || q === '"') {
        const j = src.indexOf(q, i + 1);
        const key = src.slice(i + 1, j);
        if (/^[\w.-]+$/.test(key)) out.add(`${ns}.${key}`); else whole = true;
      } else if (q === '`') {
        const j = src.indexOf('`', i + 1);
        const body = src.slice(i + 1, j);
        const d = body.indexOf('${');
        const stat = d < 0 ? body : body.slice(0, d);
        const pre = d < 0 ? stat : stat.slice(0, stat.lastIndexOf('.') + 1).replace(/\.$/, '');
        if (pre && /^[\w.-]+$/.test(pre)) out.add(`${ns}.${pre}`); else whole = true;
      } else whole = true;
    }
    for (const a of src.matchAll(anyRe)) {
      const at = a.index + a[1].length;
      if (callAt.has(at)) continue;
      // the declaration itself
      if (/(?:const|let|var)\s+$/.test(src.slice(Math.max(0, at - 8), at))) continue;
      whole = true;
    }
    if (whole) out.add(ns);
  }
  // useTranslations('ns') not bound to a plain variable: keep the whole namespace
  for (const m of src.matchAll(/useTranslations\(\s*['"]([\w.-]+)['"]/g)) {
    const before = src.slice(Math.max(0, m.index - 60), m.index);
    if (!/(?:const|let|var)\s+\w+\s*=\s*$/.test(before)) out.add(m[1]);
  }
  return out;
}

/** Drops paths already covered by a shorter one ('a' covers 'a.b'). */
function compact(paths) {
  const sorted = [...paths].sort();
  return sorted.filter((p) => !sorted.some((q) => q !== p && p.startsWith(q + '.')));
}

function walk(file, client, seen, out) {
  const key = file + '|' + client;
  if (seen.has(key)) return;
  seen.add(key);
  const src = fs.readFileSync(file, 'utf8');
  const isClient = client || /^\s*['"]use client['"]/.test(src);
  if (isClient) for (const k of keysUsed(src)) out.add(k);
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
  // the home page and every other public page each send their own strings; the marketing layout (header, footer)
  // reads only base strings (it is also in not-found.tsx, a base entry)
  home: [path.join(L, '(marketing)', 'page.tsx')],
  marketing: entries(path.join(L, '(marketing)', '(pages)')),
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
  result[g] = compact(out);
}
fs.writeFileSync('config/client-namespaces.json', JSON.stringify(result, null, 2) + '\n');
for (const [g, n] of Object.entries(result)) console.log(g.padEnd(10), n.length, n.join(' '));
