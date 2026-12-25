import { getSessionUser } from '@/lib/server/session';
import { isRealData } from '@/lib/env';
import { featureOn } from '@/lib/server/gen/agents';
import { rateLimit } from '@/lib/server/rate-limit';
import { allowedMediaUrl, mediaHostsFrom } from '@/lib/editor/media-hosts';

/**
 * GET /api/editor/media?u=<signed storage link> — the editor's clips and music from our own site.
 * Why: our storage (Cloudflare R2) sends no CORS header, so a browser refuses to record a video drawn from it
 * (error code 4, "The video could not be saved"). Same-site bytes have no such limit. Switch: editor.media_proxy.
 * Signed-in users only, our storage hosts only, signed links only, Range passed through, no redirects followed.
 */
export const dynamic = 'force-dynamic';

const PASS = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified'];

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return json(401, 'unauthorized', 'Sign in required');
  if (isRealData() && !(await featureOn('editor.media_proxy').catch(() => false))) return json(404, 'not_found', 'Not found');
  const raw = new URL(req.url).searchParams.get('u') ?? '';
  const target = allowedMediaUrl(raw, mediaHostsFrom(process.env));
  if (!target) return json(400, 'invalid_input', 'This file cannot be opened here.');
  if (!(await rateLimit('media:user', user.id).catch(() => false))) return json(429, 'rate_limited', 'Too many requests. Try again in a minute.');

  const range = req.headers.get('range');
  let res: Response;
  try {
    res = await fetch(target, {
      headers: range ? { range } : {},
      redirect: 'manual',
      signal: AbortSignal.timeout(60_000),
      cache: 'no-store',
    });
  } catch {
    return json(502, 'upstream_failed', 'The file could not be loaded. Try again.');
  }
  // an expired signed link comes back 403: say so, the editor asks for a fresh one
  if (res.status === 403) return json(410, 'link_expired', 'This file link expired. Reload the page and try again.');
  if (res.status !== 200 && res.status !== 206) return json(502, 'upstream_failed', 'The file could not be loaded. Try again.');
  const headers = new Headers();
  for (const h of PASS) { const v = res.headers.get(h); if (v) headers.set(h, v); }
  headers.set('cache-control', 'private, max-age=300');
  headers.set('x-content-type-options', 'nosniff');
  headers.set('content-disposition', 'inline');
  return new Response(res.body, { status: res.status, headers });
}

function json(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status, headers: { 'cache-control': 'no-store' } });
}
