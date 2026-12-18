/**
 * Lists every page route of the app (from app/[locale]/(all)/page.tsx), filling dynamic segments with demo values.
 *   node scripts/routes.mjs            → JSON array of { path, auth: 'public'|'user'|'admin', dynamic }
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('app/[locale]');
/** Sample values for dynamic segments (must exist in the seed / catalogs). */
const samples = {
  slug: { '/models': 'ember-motion-2', '/blog': null, '/help': null, '/app/apps': null, '/app/edit': 'upscale-image' },
  id: { '/explore': null, '/app/projects': 'prj_1', '/app/characters': 'chr_1', '/app/film': null, '/app/marketing/projects': null },
  category: { '/tools': 'video' },
  tool: { '/app/edit': 'upscale-image' },
  username: { '/u': 'layla.creates' },
};
const out = [];
function walk(dir, segs) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    if (e.name.startsWith('_') || e.name === 'api') continue;
    walk(path.join(dir, e.name), [...segs, e.name]);
  }
  if (fs.existsSync(path.join(dir, 'page.tsx'))) {
    const visible = segs.filter((s) => !(s.startsWith('(') && s.endsWith(')')));
    if (visible.some((s) => s.startsWith('[...'))) return;
    let p = '';
    let dynamic = false;
    for (const s of visible) {
      const m = s.match(/^\[(.+)\]$/);
      if (m) {
        dynamic = true;
        const v = samples[m[1]]?.[p] ?? null;
        p += '/' + (v ?? `:${m[1]}`);
      } else p += '/' + s;
    }
    p = p || '/';
    const auth = p.startsWith('/admin') ? 'admin' : p.startsWith('/app') || p === '/onboarding' ? 'user' : 'public';
    out.push({ path: p, auth, dynamic });
  }
}
walk(root, []);
out.sort((a, b) => a.path.localeCompare(b.path));
if (process.argv[1].endsWith('routes.mjs')) console.log(JSON.stringify(out, null, 1));
export default out;
