import { describe, expect, it, vi } from 'vitest';

let host = 'vinomai.com';
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host }) }));

import { plans, topUpPacks } from '@/config/plans';
import { defaultPriceTable } from '@/config/pricing';
import { models } from '@/lib/catalog/models';
import { LEGAL_PATHS } from '@/config/company';

const O = 'https://vinomai.com';

describe('/pricing.md (generated from the real price tables)', () => {
  it('lists every plan and pack with its real price, credits and the last-updated day', async () => {
    const { pricingMarkdown } = await import('@/lib/seo/llms');
    const md = await pricingMarkdown(O);
    expect(md).toMatch(/Last updated: \d{4}-\d{2}-\d{2}\./);
    for (const p of plans) expect(md).toContain(`| ${p.name.en} | $${p.priceMonthly} | $${p.priceYearly} | ${p.monthlyCredits} |`);
    for (const k of topUpPacks) expect(md).toContain(`| ${k.credits} ✦ | $${k.priceUsd} | ${k.credits} | ${k.bonus} |`);
  });

  it('prices every open model from the price table (same numbers the server charges)', async () => {
    const { pricingMarkdown } = await import('@/lib/seo/llms');
    const md = await pricingMarkdown(O);
    const open = models.filter((m) => !m.utility && m.enabled && !m.comingSoon && ['image', 'video', 'audio'].includes(m.kind) && defaultPriceTable.modelBase[m.slug]);
    expect(open.length).toBeGreaterThan(5);
    for (const m of open) {
      const row = md.split('\n').find((l) => l.startsWith(`| [${m.name}](${O}/en/models/${m.slug})`));
      expect(row, m.slug).toBeTruthy();
      expect(row).toContain(`${defaultPriceTable.modelBase[m.slug].perUnit} ✦ per`);
    }
    for (const m of models.filter((x) => x.comingSoon || !x.enabled)) expect(md).not.toContain(`/models/${m.slug})`);
    expect(md).toContain('## Editing tools');
  });

  it('carries the refund rule from the published Refund Policy, and the legal links', async () => {
    const { pricingMarkdown } = await import('@/lib/seo/llms');
    const md = await pricingMarkdown(O);
    expect(md).toContain('within 14 days for a full refund');
    expect(md).toContain(`${O}/en${LEGAL_PATHS.refunds}`);
    expect(md).toContain('Rival Shop Ltd, trading as VINOM AI');
  });
});

describe('/llms.txt', () => {
  it('describes VINOM with links to every important page, in English with an Arabic section', async () => {
    const { llmsText } = await import('@/lib/seo/llms');
    const t = await llmsText(O);
    expect(t.startsWith('# VINOM AI\n\n> ')).toBe(true);
    const legal = Object.values(LEGAL_PATHS).filter((x) => x.startsWith('/legal'));
    for (const p of ['/pricing', '/models', '/tools', '/help', '/contact', ...legal]) expect(t).toContain(`${O}/en${p})`);
    expect(t).toContain(`${O}/pricing.md`);
    // every tool category on the site is linked (en + ar)
    const { tools } = await import('@/lib/catalog/tools');
    for (const c of new Set(tools.map((x) => x.category))) {
      expect(t).toContain(`${O}/en/tools/${c})`);
      expect(t).toContain(`${O}/ar/tools/${c})`);
    }
    expect(t).toContain('## بالعربية');
    expect(t).toContain(`${O}/ar/pricing)`);
    expect(t).toContain(`${O}/ar${LEGAL_PATHS.refunds})`);
    for (const line of t.split('\n').filter((l) => l.startsWith('- ['))) expect(line).toMatch(/^- \[[^\]]+\]\(https:\/\/vinomai\.com\/[^)]*\)(: .+)?$/);
  });

  it('every link names https://vinomai.com, whatever host served the request', async () => {
    for (const h of ['open-deepskyblue-dolphin-04.hostingersite.com', 'poetic-lemonchiffon-rail-50.hostingersite.com', 'vinomai.com']) {
      host = h;
      for (const mod of [await import('@/app/llms.txt/route'), await import('@/app/pricing.md/route')]) {
        const body = await (await mod.GET()).text();
        const urls = body.match(/https?:\/\/[^\s)|]+/g) ?? [];
        expect(urls.length).toBeGreaterThan(5);
        for (const u of urls) expect(u.startsWith('https://vinomai.com/') || u === 'https://vinomai.com.' || u === 'https://vinomai.com', u).toBe(true);
        expect(body).not.toContain('hostingersite');
      }
    }
    host = 'vinomai.com';
  });

  it('the routes answer text/plain and text/markdown (demo data: on)', async () => {
    const llms = await import('@/app/llms.txt/route');
    const r = await llms.GET();
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('text/plain');
    const pm = await import('@/app/pricing.md/route');
    const r2 = await pm.GET();
    expect(r2.status).toBe(200);
    expect(r2.headers.get('content-type')).toContain('text/markdown');
    expect(await r2.text()).toContain('# VINOM AI pricing');
  });
});
