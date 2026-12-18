import { ok, latency, withAdmin } from '@/lib/server/http';
import { presets, presetCategories } from '@/lib/catalog/presets';
import { effectivePreset } from '@/lib/server/admin';

/** GET /api/admin/presets?q=&category=&status=&page=&pageSize= */
export const GET = withAdmin(async (_admin, req) => {
  await latency();
  const sp = new URL(req.url).searchParams;
  const q = (sp.get('q') ?? '').trim().toLowerCase();
  const category = sp.get('category');
  const status = sp.get('status');
  const page = Math.max(1, Number(sp.get('page')) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(sp.get('pageSize')) || 25));
  let rows = presets.map((p) => effectivePreset(p.id));
  if (q) rows = rows.filter((p) => p.id.includes(q) || p.name.en.toLowerCase().includes(q) || p.name.ar.includes(q));
  if (category) rows = rows.filter((p) => p.category === category);
  if (status === 'enabled') rows = rows.filter((p) => p.enabled);
  if (status === 'disabled') rows = rows.filter((p) => !p.enabled);
  if (status === 'featured') rows = rows.filter((p) => p.featured);
  rows.sort((a, b) => Number(b.featured) - Number(a.featured) || b.popularity - a.popularity);
  return ok({ items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize, categories: presetCategories });
});
