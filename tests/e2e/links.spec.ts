import { test, expect } from '@playwright/test';
import fs from 'node:fs';

/** Runs after routes.spec: every internal link found on any page must resolve (< 400). */
test('no broken internal links', async ({ request }, info) => {
  test.skip(info.project.name !== 'desktop', 'desktop only');
  const dir = 'test-results/links';
  test.skip(!fs.existsSync(dir), 'run routes.spec first');
  const all = new Set<string>();
  for (const f of fs.readdirSync(dir)) for (const l of JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')) as string[]) all.add(l.split('#')[0]);
  await request.post('/api/auth/demo', { data: { as: 'admin' } });
  const broken: string[] = [];
  for (const l of [...all].filter((x) => x && !x.startsWith('/api') && !/\.(jpg|png|mp4|mp3|svg|json|pdf)$/.test(x))) {
    const r = await request.get(l, { maxRedirects: 5 });
    if (r.status() >= 400) broken.push(`${r.status()} ${l}`);
  }
  expect(broken).toEqual([]);
});
