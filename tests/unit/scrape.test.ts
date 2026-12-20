import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { isPrivateAddress, parseProductHtml, parsePublicUrl } from '@/lib/server/gen/scrape';
import { adAspect, adProviderPrompt } from '@/lib/catalog/ad-styles';

describe('product page reader', () => {
  it('blocks private, loopback and odd URLs', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ['8.8.8.8', '104.16.1.1', '2606:4700::1111']) expect(isPrivateAddress(ip), ip).toBe(false);
    expect(() => parsePublicUrl('http://localhost/x')).toThrow();
    expect(() => parsePublicUrl('http://169.254.169.254/latest')).toThrow();
    expect(() => parsePublicUrl('https://user:pw@shop.com/')).toThrow();
    expect(() => parsePublicUrl('https://shop.com:8080/')).toThrow();
    expect(() => parsePublicUrl('file:///etc/passwd')).toThrow();
    expect(parsePublicUrl('shop.example.com/p/1').toString()).toBe('https://shop.example.com/p/1');
  });

  it('reads JSON-LD Product first, then meta tags', () => {
    const html = `<html><head><title>Shop | Oud Perfume</title>
      <meta property="og:title" content="Oud Royal 100ml &amp; gift box">
      <meta name="description" content="A deep oud perfume. Lasts all day.">
      <meta property="og:image" content="/img/oud.jpg">
      <script type="application/ld+json">{"@graph":[{"@type":"WebSite"},{"@type":"Product","name":"Oud Royal","image":["https://cdn.shop.com/a.jpg",{"url":"https://cdn.shop.com/b.png"}],"offers":{"price":"249","priceCurrency":"sar"}}]}</script>
      </head><body><h1>Oud Royal</h1><script>var x=1</script></body></html>`;
    const f = parseProductHtml(html, 'https://www.shop.com/p/oud');
    expect(f.title).toBe('Oud Royal');
    expect(f.price).toBe('249');
    expect(f.currency).toBe('SAR');
    expect(f.host).toBe('shop.com');
    expect(f.images).toEqual(['https://cdn.shop.com/a.jpg', 'https://cdn.shop.com/b.png', 'https://www.shop.com/img/oud.jpg']);
    expect(f.description).toBe('A deep oud perfume. Lasts all day.');
    expect(f.text).not.toContain('var x');
  });

  it('writes the ad prompt on the server', () => {
    expect(adAspect('4:5')).toBe('3:4');
    expect(adAspect('9:16')).toBe('9:16');
    const p = adProviderPrompt('ugc', 'Oud Royal — 249 SAR');
    expect(p).toContain('handheld');
    expect(p).toContain('Oud Royal');
    expect(p).toContain('No on-screen text');
  });
});

describe('ad frame', () => {
  it('sizes frames and spots share cards', async () => {
    const { frameSize } = await import('@/lib/server/gen/mask');
    const { isShareCard } = await import('@/lib/server/gen/scrape');
    expect(frameSize('9:16')).toEqual({ w: 720, h: 1280 });
    expect(frameSize('16:9')).toEqual({ w: 1280, h: 720 });
    expect(frameSize('3:4')).toEqual({ w: 960, h: 1280 });
    expect(isShareCard(1200, 630)).toBe(true);
    expect(isShareCard(1000, 1000)).toBe(false);
  });
  it('fits a wide photo into a tall frame without cropping', async () => {
    const sharp = (await import('sharp')).default;
    const { fitToFrame } = await import('@/lib/server/gen/mask');
    const wide = await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#c86428' } }).jpeg().toBuffer();
    const out = await fitToFrame(wide, '9:16');
    const m = await sharp(out!).metadata();
    expect([m.width, m.height]).toEqual([720, 1280]);
    const square = await sharp({ create: { width: 900, height: 1600, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    expect(await fitToFrame(square, '9:16')).toBeNull();
  });
});

describe('shop image URLs', () => {
  it('asks Shopify CDNs for a smaller copy', async () => {
    const { sizedImageUrl } = await import('@/lib/server/gen/scrape');
    expect(sizedImageUrl('https://ridge.com/cdn/shop/files/a.png?v=1')).toBe('https://ridge.com/cdn/shop/files/a.png?v=1&width=1600');
    expect(sizedImageUrl('https://cdn.shopify.com/s/files/a.jpg')).toBe('https://cdn.shopify.com/s/files/a.jpg?width=1600');
    expect(sizedImageUrl('https://img.example.com/a.jpg')).toBe('https://img.example.com/a.jpg');
  });
});
