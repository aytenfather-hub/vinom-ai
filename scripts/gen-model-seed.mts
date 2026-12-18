/**
 * Prints the SQL that seeds `models`, `pricing_rules` and `model_routes` from the code catalog
 * (lib/catalog/models.ts, config/price-table.ts, lib/catalog/routes.ts).
 *   npx tsx scripts/gen-model-seed.mts > /tmp/seed.sql
 * Inserts only (on conflict do nothing): live prices and on/off switches that admins changed are kept.
 */
import { models } from '../lib/catalog/models';
import { modelBase, toolBase } from '../config/price-table';
import { routes } from '../lib/catalog/routes';

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const j = (o: unknown) => `${q(JSON.stringify(o))}::jsonb`;
const out: string[] = [];

out.push('insert into public.models (slug, kind, name, provider_id, provider_model, enabled, coming_soon, tags, sort, meta) values');
out.push(models.map((m) => {
  const primary = routes.filter((r) => r.model === m.slug).sort((a, b) => a.priority - b.priority)[0];
  const meta = { maker: m.maker, description: m.description, utility: Boolean(m.utility) };
  return `  (${q(m.slug)}, ${q(m.kind)}, ${q(m.name)}, ${q(primary?.provider ?? 'replicate')}, ${primary ? q(primary.providerModel) : 'null'}, ${m.enabled && !m.comingSoon}, ${Boolean(m.comingSoon)}, array[${m.tags.map(q).join(', ')}]::text[], ${m.order}, ${j(meta)})`;
}).join(',\n'));
out.push('on conflict (slug) do nothing;\n');

out.push('insert into public.pricing_rules (tool, model_slug, unit, credits_per_unit, provider_usd_per_unit, multipliers) values');
const rows: string[] = [];
for (const [slug, p] of Object.entries(modelBase)) {
  rows.push(`  ('model', ${q(slug)}, ${q(p.unit)}, ${p.perUnit}, ${p.providerUsdPerUnit}, ${j(p.res ? { res: p.res } : {})})`);
}
for (const [tool, p] of Object.entries(toolBase)) {
  rows.push(`  (${q(tool)}, null, ${q(p.unit)}, ${p.perUnit}, ${p.providerUsdPerUnit}, '{}'::jsonb)`);
}
out.push(rows.join(',\n'));
out.push('on conflict (tool, model_slug) do nothing;\n');

out.push('insert into public.model_routes (model_slug, provider_id, provider_model, provider_model_with_image, priority, versioned) values');
out.push(routes.map((r) => `  (${q(r.model)}, ${q(r.provider)}, ${q(r.providerModel)}, ${r.providerModelWithImage ? q(r.providerModelWithImage) : 'null'}, ${r.priority}, ${Boolean(r.versioned)})`).join(',\n'));
out.push('on conflict (model_slug, provider_id) do nothing;');

console.log(out.join('\n'));
