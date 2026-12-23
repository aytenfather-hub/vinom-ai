import { SITE_ORIGIN } from '@/lib/seo/index-policy';
import { llmsOn, pricingMarkdown } from '@/lib/seo/llms';

/** GET /pricing.md — plans, packs and every model's price in Markdown, from the live price table. Flag `seo.llms_txt`. */
/** Links always name https://vinomai.com, never the host that served the request (staging, Hostinger's own name). */
export const dynamic = 'force-dynamic';
export async function GET() {
  if (!(await llmsOn())) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  return new Response(await pricingMarkdown(SITE_ORIGIN), {
    headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'public, max-age=300, s-maxage=300' },
  });
}
