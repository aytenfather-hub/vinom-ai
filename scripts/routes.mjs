/**
 * Lists every page route of the app (from app/[locale]/(all)/page.tsx), filling dynamic segments with demo values.
 *   node scripts/routes.mjs            → JSON array of { path, auth: 'public'|'user'|'admin', dynamic }
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('app/[locale]');
/** Sample values for dynamic segments (must exist in the seed / catalogs). */
const samples = {
  slug: { '/models': 'seedance-1-lite', '/blog': 'video-prompts-that-move', '/help': 'create-your-first-image', '/app/apps': 'ramadan-lantern', '/app/edit': 'upscale-image' },
  id: { '/explore': 'gen_u_pro_0', '/app/projects': 'prj_1', '/app/characters': 'chr_1', '/app/film': 'prj_2', '/app/marketing/projects': 'prj_1', '/admin/users': 'u_pro' },
  category: { '/tools': ['video', 'image', 'audio', 'edit'] },
  tool: { '/app/edit': ['upscale-image', 'upscale-video', 'remove-bg', 'inpaint', 'outpaint', 'relight', 'stabilize', 'color', 'reframe', 'compress'] },
  username: { '/u': 'layla.creates' },
  section: { '/app/settings': ['profile', 'account', 'security', 'billing', 'credits', 'defaults', 'notifications', 'language', 'appearance', 'api-keys', 'referrals', 'privacy', 'team'] },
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
    let paths = [''];
    let dynamic = false;
    for (const s of visible) {
      const m = s.match(/^\[(.+)\]$/);
      const prefix = paths[0];
      if (m) {
        dynamic = true;
        const v = samples[m[1]]?.[prefix] ?? null;
        const vals = Array.isArray(v) ? v : [v ?? `:${m[1]}`];
        paths = paths.flatMap((pp) => vals.map((x) => `${pp}/${x}`));
      } else paths = paths.map((pp) => `${pp}/${s}`);
    }
    for (let p of paths) {
      p = p || '/';
      const auth = p.startsWith('/admin') ? 'admin' : p.startsWith('/app') || p === '/onboarding' ? 'user' : 'public';
      out.push({ path: p, auth, dynamic });
    }
  }
}
walk(root, []);
out.sort((a, b) => a.path.localeCompare(b.path));
if (process.argv[1].endsWith('routes.mjs')) console.log(JSON.stringify(out, null, 1));
export default out;
