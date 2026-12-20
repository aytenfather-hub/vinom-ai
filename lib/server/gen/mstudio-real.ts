import 'server-only';
import { fetchImageDataUrl, fetchProductPage, ScrapeError } from './scrape';
import { readProductPage } from './agents';
import { uploadAsset } from './assets';
import type { ScrapedProduct } from '@/components/mstudio/types';

/**
 * URL → ad (real mode): read the public product page, let Claude Haiku pick the name and selling points,
 * and copy up to 3 product photos into the caller's own library so they can be used as the ad's first frame.
 */
export async function scrapeRealProduct(userId: string, url: string, lang: 'ar' | 'en'): Promise<{ ok: true; product: ScrapedProduct & { assetIds: string[] } } | { ok: false; status: number; code: string; message: string }> {
  let page;
  try {
    page = await fetchProductPage(url);
  } catch (e) {
    const code = e instanceof ScrapeError ? e.code : 'fetch_failed';
    return { ok: false, status: code === 'invalid_url' || code === 'blocked_url' ? 400 : 422, code: code === 'blocked_url' ? 'invalid_url' : code, message: 'We could not read this page. Check the link, or add the product details yourself.' };
  }
  const facts = await readProductPage(userId, page, lang).catch(() => ({
    name: page.title.split(/[|–—-]/)[0].trim().slice(0, 120),
    benefits: page.description.split(/(?<=[.!؟?])\s+/).map((x) => x.trim()).filter((x) => x.length > 8).slice(0, 4),
  }));

  const images: string[] = [];
  const assetIds: string[] = [];
  for (const [i, src] of page.images.entries()) {
    if (assetIds.length >= 3) break;
    const dataUrl = await fetchImageDataUrl(src);
    if (!dataUrl) continue;
    const up = await uploadAsset(userId, { name: `${page.host}-${i + 1}`.slice(0, 160), dataUrl });
    if (!up.ok) continue;
    assetIds.push(up.asset.id);
    images.push(up.asset.url);
  }
  return {
    ok: true,
    product: { url: page.url, host: page.host, name: facts.name || page.title, price: page.price, currency: page.currency, images, benefits: facts.benefits, assetIds },
  };
}
