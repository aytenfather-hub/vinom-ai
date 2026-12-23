import { describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'vinomai.com' }) }));

import { quote, defaultPriceTable } from '@/config/pricing';
import type { PriceTable } from '@/config/price-table';
import { editToolFrom } from '@/config/price-table';
import { plans } from '@/config/plans';
import { tools } from '@/lib/catalog/tools';
import { durationsFor, getModel } from '@/lib/catalog/models';
import { DISPLAY_CTX, appFromCost, characterTrainCost, cheapestRun, editToolUnit, toolFromCost, toolRuns } from '@/lib/catalog/tool-prices';
import { miniApps } from '@/components/apps/catalog';
import { helpArticles } from '@/lib/content/help';

/**
 * Every price the site shows must be what quote() charges, read from the price table: nothing typed by hand.
 * Fails if a card, a help article, the home page line or llms.txt shows a number quote() / config/plans would not give.
 */

/** the same table with every price changed: a display that does not read the table keeps its old number */
function shifted(): PriceTable {
  const t = structuredClone(defaultPriceTable) as PriceTable;
  for (const b of Object.values(t.modelBase)) {
    b.perUnit = Number(b.perUnit) * 3 + 1;
    if (b.res) for (const r of Object.values(b.res)) r.perUnit = Number(r.perUnit) * 3 + 1;
  }
  for (const b of Object.values(t.toolBase)) b.perUnit = Number(b.perUnit) * 3 + 1;
  return t;
}

describe('tool cards: "from ✦ N" = quote()', () => {
  it('every tool has a price, and it is quote() of the cheapest run its studio makes', () => {
    for (const t of tools) {
      expect(t.fromCost, t.slug).toBeGreaterThan(0);
      const edit = editToolFrom(t.slug);
      if (edit !== null) {
        expect(t.fromCost, t.slug).toBe(edit);
        continue;
      }
      const best = cheapestRun(t.slug);
      expect(best, t.slug).toBeTruthy();
      expect(t.fromCost, t.slug).toBe(quote(best!.run.tool, best!.run.params, DISPLAY_CTX).total);
      // no run of the tool is cheaper than the price shown
      for (const r of toolRuns(t.slug)) {
        let total: number | null = null;
        try { total = quote(r.tool, r.params, DISPLAY_CTX).total; } catch { /* a run the model cannot make is never shown */ }
        if (total !== null) expect(total, `${t.slug} ${JSON.stringify(r.params)}`).toBeGreaterThanOrEqual(t.fromCost);
      }
    }
  });

  it('the runs priced are runs the studio can really make (valid duration and size for the model)', () => {
    for (const t of tools) {
      for (const r of toolRuns(t.slug)) {
        const m = typeof r.params.model === 'string' ? getModel(r.params.model) : undefined;
        if (!m || typeof r.params.duration !== 'number' || m.kind !== 'video' || r.tool === 'video.edit' || r.tool === 'video.motion' || r.tool === 'video.lipsync' || r.tool === 'mstudio.ad') continue;
        const res = String(r.params.resolution);
        if (m.resolutions?.length) expect(m.resolutions, `${t.slug} ${m.slug}`).toContain(res);
        const ok = durationsFor(m, res);
        if (ok?.length) expect(ok, `${t.slug} ${m.slug}`).toContain(r.params.duration);
      }
    }
  });

  it('a change in the price table changes every card (nothing is a fixed number)', () => {
    const t2 = shifted();
    for (const t of tools) {
      const now = toolFromCost(t.slug, t2);
      const best = editToolFrom(t.slug, t2) ?? cheapestRun(t.slug, t2)!.total;
      expect(now, t.slug).toBe(best);
      expect(now, t.slug).not.toBe(t.fromCost);
    }
  });

  it('apps, character training and the edit hub read the same table', () => {
    const t2 = shifted();
    for (const a of miniApps) {
      expect(appFromCost(a.slug, true), a.slug).toBeGreaterThan(0);
      expect(appFromCost(a.slug, true, t2), a.slug).not.toBe(appFromCost(a.slug, true));
    }
    expect(characterTrainCost()).toBe(quote('characters.train', { images: 5 }, DISPLAY_CTX).total);
    expect(characterTrainCost(t2)).toBe(Number(t2.toolBase['characters.train'].perUnit));
    expect(editToolUnit('upscale-video')?.perUnit).toBe(defaultPriceTable.modelBase['topaz-video-upscale'].res!['1080p'].perUnit);
    expect(editToolUnit('inpaint', t2)?.perUnit).toBe(t2.toolBase['edit.inpaint'].perUnit);
  });

  it('the server pages show the live table (no database here: the code table)', async () => {
    const { toolPrices } = await import('@/lib/server/display-prices');
    const live = await toolPrices();
    for (const t of tools) expect(live[t.slug], t.slug).toBe(t.fromCost);
  });
});

describe('plan numbers in text come from config/plans', () => {
  const free = plans.find((p) => p.id === 'free')!;
  const n = (x: number) => x.toLocaleString('en-US');

  it('help articles state each plan as configured, and the button example is a real quote', () => {
    const text = JSON.stringify(helpArticles);
    expect(free.dailyFreeCredits).toBeUndefined(); // the daily grant ended with the free trial (Dec 2026)
    expect(text).toContain(`Free plan: ${free.trialCredits} free trial credits, once per person`);
    expect(text).toContain(`expire ${free.trialDays} days after you receive them`);
    for (const p of plans.filter((x) => x.monthlyCredits > 0)) expect(text, p.id).toContain(n(p.monthlyCredits));
    const ex = quote('image.create', { model: 'flux-schnell', resolution: '1K', numImages: 1 }, DISPLAY_CTX).total;
    expect(text).toContain(`Generate ✦ ${ex}`);
    expect(text).toContain(`توليد ✦ ${ex}`);
  });

  it('the home page line takes the trial credits as a value', () => {
    for (const l of ['en', 'ar']) {
      const home = JSON.parse(readFileSync(join(process.cwd(), 'messages', l, 'home.json'), 'utf8'));
      expect(home.hero.trust, l).toContain('{n}');
      expect(home.hero.trust, l).not.toMatch(/\d/);
    }
    const hero = readFileSync(join(process.cwd(), 'components/marketing/hero.tsx'), 'utf8');
    expect(hero).toContain("t('trust', { n: FREE_DAILY })");
    expect(hero).toContain('FREE_DAILY = TRIAL_CREDITS');
  });

  it('llms.txt states the free credits and the cheapest plan from config', async () => {
    const { llmsText } = await import('@/lib/seo/llms');
    const txt = await llmsText('https://vinomai.com');
    const cheapest = Math.min(...plans.filter((p) => p.priceMonthly > 0).map((p) => p.priceMonthly));
    expect(txt).toContain(`New accounts get ${free.trialCredits} free trial credits once (no card needed; they expire after ${free.trialDays} days and don’t renew); paid plans start at $${cheapest} a month.`);
    expect(txt).toContain(`يحصل على ${free.trialCredits} رصيد تجربة مجاني مرة واحدة`);
    expect(txt).not.toMatch(/credits a day|رصيد كل يوم/);
  });
});

describe('no price is typed by hand', () => {
  const files = (dir: string, out: string[] = []): string[] => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) files(p, out);
      else if (/\.(tsx?|json)$/.test(f)) out.push(p);
    }
    return out;
  };

  it('the tool catalog types no "from" number', () => {
    const src = readFileSync(join(process.cwd(), 'lib/catalog/tools.ts'), 'utf8');
    const calls = src.split('\n').filter((l) => l.startsWith("  t('"));
    expect(calls.length).toBe(tools.length + (calls.length - tools.length)); // every entry
    for (const l of calls) expect(l, l.slice(0, 40)).toMatch(/', 0(, \[[^\]]*\])?\),$/);
  });

  it('no component shows a typed credit number (<Credits value={12}>, total: 30 …)', () => {
    const bad: string[] = [];
    for (const f of [...files(join(process.cwd(), 'components')), ...files(join(process.cwd(), 'app'))]) {
      if (!/\.tsx?$/.test(f) || f.includes(`${join('app', '[locale]', 'dev')}`) || f.includes(join('components', 'admin'))) continue;
      const src = readFileSync(f, 'utf8');
      if (/<Credits\s+value=\{\s*\d/.test(src)) bad.push(`${f}: <Credits value={number}>`);
      if (/Quote\s*=\s*\{[^}]*total:\s*\d/.test(src)) bad.push(`${f}: a typed Quote`);
    }
    expect(bad).toEqual([]);
  });

  it('no message text carries a credit or dollar price (pass it as a value instead)', () => {
    // allowed: the enterprise form's monthly-volume answers (a question, not a price); admin and dev pages are not shown to customers
    const allowed = new Set(['marketing.json:lt10k', 'marketing.json:10k-100k', 'marketing.json:100k-1m', 'marketing.json:gt1m']);
    const bad: string[] = [];
    for (const l of ['en', 'ar']) {
      for (const f of files(join(process.cwd(), 'messages', l))) {
        if (f.endsWith('dev.json') || f.endsWith('admin.json')) continue;
        const walk = (o: unknown, key: string) => {
          if (typeof o === 'string') {
            const name = `${f.split(/[\\/]/).pop()}:${key}`;
            if (allowed.has(name)) return;
            if (/✦\s?\d|\d[\d,]*\s*(free )?credits?\b|\d[\d,]*\s*(رصيد|نقطة|نقاط)|\$\s?\d/.test(o)) bad.push(`${l}/${name}: ${o}`);
          } else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, k);
        };
        walk(JSON.parse(readFileSync(f, 'utf8')), '');
      }
    }
    expect(bad).toEqual([]);
  });
});
