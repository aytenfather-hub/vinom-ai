import { headers } from 'next/headers';
import { originFor } from '@/lib/seo/index-policy';
import { llmsOn, llmsText } from '@/lib/seo/llms';

/** GET /llms.txt — VINOM described for AI assistants (llmstxt.org format). Flag `seo.llms_txt`. */
export const dynamic = 'force-dynamic';
export async function GET() {
  if (!(await llmsOn())) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const h = await headers();
  const origin = originFor(h.get('x-forwarded-host') ?? h.get('host'), h.get('x-forwarded-proto') ?? 'https');
  return new Response(await llmsText(origin), {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=300, s-maxage=300' },
  });
}
