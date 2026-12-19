import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { getDb } from '@/lib/server/db';
import { createGeneration, publicGeneration, refreshActiveFor } from '@/lib/server/jobs';
import { getModel } from '@/lib/catalog/models';
import { isRealData } from '@/lib/env';
import { refreshActiveFor as refreshReal, startGeneration } from '@/lib/server/gen/engine';
import { listGenerations } from '@/lib/server/gen/api';

/**
 * GET /api/generations?kind=image|video|audio&tool=image.create&status=succeeded&model=..&favorite=1&projectId=..&q=..&from=YYYY-MM-DD&to=YYYY-MM-DD&limit=50&offset=0
 * Only the caller's own rows are ever returned.
 */
export const GET = withUser(async (user, req) => {
  if (isRealData()) {
    await refreshReal(user.id);
    return ok(await listGenerations(user.id, new URL(req.url).searchParams));
  }
  await refreshActiveFor(user.id);
  const sp = new URL(req.url).searchParams;
  const kind = sp.get('kind');
  const tool = sp.get('tool');
  const toolPrefix = sp.get('toolPrefix');
  const status = sp.get('status');
  const model = sp.get('model');
  const fav = sp.get('favorite') === '1';
  const projectId = sp.get('projectId');
  const q = sp.get('q')?.toLowerCase();
  const limit = Math.min(200, Number(sp.get('limit') ?? 60));
  const offset = Number(sp.get('offset') ?? 0);
  let rows = [...getDb().generations.values()].filter((g) => g.userId === user.id && !g.deletedAt);
  if (kind) rows = rows.filter((g) => (g.outputs[0]?.kind ?? getModel(g.model)?.kind ?? (g.tool.startsWith('video') || g.tool.startsWith('mstudio') || g.tool.startsWith('film') ? 'video' : g.tool.startsWith('audio') ? 'audio' : 'image')) === kind);
  if (tool) rows = rows.filter((g) => g.tool === tool);
  if (toolPrefix) rows = rows.filter((g) => (g.tool ?? '').startsWith(toolPrefix));
  if (status) rows = rows.filter((g) => g.status === status);
  if (model) rows = rows.filter((g) => g.model === model);
  if (fav) rows = rows.filter((g) => g.favorite);
  if (projectId) rows = rows.filter((g) => g.projectId === projectId);
  if (q) rows = rows.filter((g) => g.prompt.toLowerCase().includes(q));
  // date range (ISO date or datetime, inclusive) — used by /app/history
  const from = sp.get('from'); if (from) rows = rows.filter((g) => g.createdAt >= from);
  const to = sp.get('to'); if (to) rows = rows.filter((g) => g.createdAt.slice(0, to.length) <= to);
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return ok({ items: rows.slice(offset, offset + limit).map(publicGeneration), total: rows.length });
}, { real: true });

/** POST /api/generations — body: { tool, prompt, params, inputs?, projectId? } (NO cost field: rejected) */
export const POST = withUser(async (user, req) => {
  if (!isRealData()) await latency(150, 350);
  const res = isRealData() ? await startGeneration(user, await readJson(req)) : await createGeneration(user, await readJson(req));
  if (!res.ok) {
    const r = fail(res.status, res.code, res.message);
    if (res.needed !== undefined) return Response.json({ error: { code: res.code, message: res.message, needed: res.needed, balance: res.balance } }, { status: res.status });
    if ('reason' in res && res.reason) return Response.json({ error: { code: res.code, message: res.message, reason: res.reason } }, { status: res.status });
    return r;
  }
  return ok({ generation: publicGeneration(res.generation) }, { status: 201 });
}, { real: true });
