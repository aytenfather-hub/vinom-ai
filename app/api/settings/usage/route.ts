import { latency, ok, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { getModel } from '@/lib/catalog/models';
import { isRealData } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';

/** GET /api/settings/usage?days=30 — credits spent by tool category, by model and by day (refunded jobs excluded). */
export const GET = withUser(async (user, req) => {
  await latency();
  const days = Math.min(90, Math.max(7, Number(new URL(req.url).searchParams.get('days')) || 30));
  const since = Date.now() - days * 864e5;
  type G = { status: string; cost: number; tool: string; model: string; refunded?: boolean; createdAt: string };
  let gens: G[];
  if (isRealData()) {
    const { data, error } = await createServiceClient().from('generations').select('status, cost, tool, model_slug, refunded, created_at')
      .eq('user_id', user.id).gte('created_at', new Date(since).toISOString()).limit(5000);
    if (error) throw error;
    gens = (data ?? []).map((g) => ({ status: g.status, cost: g.cost, tool: g.tool, model: g.model_slug ?? '', refunded: g.refunded, createdAt: g.created_at }));
  } else gens = [...getDb().generations.values()].filter((g) => g.userId === user.id && Date.parse(g.createdAt) >= since);
  const charged = gens.filter((g) => !g.refunded && (g.status === 'succeeded' || g.status === 'running' || g.status === 'queued'));
  const byTool = new Map<string, { credits: number; count: number }>();
  const byModel = new Map<string, { credits: number; count: number }>();
  const byDay = new Map<string, number>();
  for (const g of charged) {
    const tool = g.tool.split('.')[0] || 'other';
    const t = byTool.get(tool) ?? { credits: 0, count: 0 };
    t.credits += g.cost; t.count++; byTool.set(tool, t);
    const m = byModel.get(g.model) ?? { credits: 0, count: 0 };
    m.credits += g.cost; m.count++; byModel.set(g.model, m);
    const day = g.createdAt.slice(0, 10);
    byDay.set(day, (byDay.get(day) ?? 0) + g.cost);
  }
  const dayRows: { date: string; credits: number }[] = [];
  for (let i = Math.min(days, 14) - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    dayRows.push({ date: d, credits: byDay.get(d) ?? 0 });
  }
  return ok({
    days,
    total: charged.reduce((s, g) => s + g.cost, 0),
    generations: charged.length,
    refunded: gens.filter((g) => g.refunded).reduce((s, g) => s + g.cost, 0),
    byTool: [...byTool].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.credits - a.credits),
    byModel: [...byModel].map(([key, v]) => ({ key, name: getModel(key)?.name ?? key, ...v })).sort((a, b) => b.credits - a.credits).slice(0, 8),
    byDay: dayRows,
  });
}, { real: true });
