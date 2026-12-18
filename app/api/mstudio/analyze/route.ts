import { fail, latency, ok, readJson, withUser } from '@/lib/server/http';
import { analyzeAd } from '@/lib/server/mstudio';

/** POST { url } — mock analysis of a reference ad (structure, hook, pacing). */
export const POST = withUser(async (_user, req) => {
  const body = await readJson<{ url?: unknown }>(req);
  const url = typeof body.url === 'string' ? body.url.slice(0, 4096) : '';
  if (!url) return fail(400, 'invalid_body', 'Reference required');
  await latency(1500, 2400);
  return ok({ analysis: analyzeAd(url), demo: true });
});
