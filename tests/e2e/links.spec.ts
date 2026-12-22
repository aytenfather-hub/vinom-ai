import { test, expect, request as pwRequest } from '@playwright/test';
import fs from 'node:fs';

/**
 * Runs after routes.spec: every internal link found on any page must resolve (< 400).
 * Admin links are checked as the demo admin, all others as the demo Pro user (who owns the seeded
 * projects/characters — another user correctly gets 404 there because of ownership checks).
 */
test('no broken internal links', async ({ baseURL }, info) => {
  test.skip(info.project.name !== 'desktop', 'desktop only');
  test.setTimeout(15 * 60_000); // hundreds of links, one by one (a dev server compiles each page on first visit)
  const dir = '.e2e-cache/links';
  test.skip(!fs.existsSync(dir), 'run routes.spec first');
  const byUser: Record<'pro' | 'admin', Set<string>> = { pro: new Set(), admin: new Set() };
  for (const f of fs.readdirSync(dir)) {
    for (const l of JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')) as string[]) {
      const href = l.split('#')[0];
      byUser[/^(\/(ar|en))?\/admin(\/|$|\?)/.test(href) ? 'admin' : 'pro'].add(href);
    }
  }
  const broken: string[] = [];
  for (const who of ['pro', 'admin'] as const) {
    const ctx = await pwRequest.newContext({ baseURL });
    await ctx.post('/api/auth/demo', { data: { as: who } });
    for (const l of [...byUser[who]].filter((x) => x && !x.startsWith('/api') && !/\.(jpg|png|mp4|mp3|svg|json|pdf)$/.test(x))) {
      const r = await ctx.get(l, { maxRedirects: 5 });
      if (r.status() >= 400) broken.push(`${r.status()} ${l} (as ${who})`);
    }
    await ctx.dispose();
  }
  expect(broken).toEqual([]);
});
