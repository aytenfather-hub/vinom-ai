import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Anything a customer can see must work. Features that do not run for real yet are hidden on the real site until their
 * flag (config/availability READY_FLAGS) is turned on; nothing is deleted.
 */
const state = vi.hoisted(() => ({ real: true, on: new Set<string>() }));
vi.mock('@/lib/env', async (orig) => ({
  ...(await orig<typeof import('@/lib/env')>()),
  isRealData: () => state.real,
  integrations: () => ({ supabase: false }),
}));
vi.mock('@/lib/server/gen/agents', () => ({ featureOn: async (k: string) => state.on.has(k) }));
vi.mock('@/lib/server/gen/catalog', () => ({ liveCatalog: async () => { throw new Error('no database in tests'); } }));

const { READY_FLAGS, READY_PAGES, ALL_READY_FLAGS, CREATORS_APPLY_FLAG, LIVE_EDIT_TOOLS, notReady, pageNotReady } = await import('@/config/availability');
const { editTools, tools, getTool } = await import('@/lib/catalog/tools');
const { hiddenTools, shownTools, hiddenPages, creatorsApplyOpen } = await import('@/lib/server/ready');
const { PUBLIC_FLAGS } = await import('@/app/api/catalog/route');
const { llmsText, pricingMarkdown } = await import('@/lib/seo/llms');
const { publicPages } = await import('@/lib/seo/public-pages');
const fs = await import('node:fs');

const READY = Object.keys(READY_FLAGS);
const origin = 'https://vinomai.com';

describe('features that are not ready', () => {
  beforeEach(() => { state.real = true; state.on = new Set(); });

  it('every edit tool the server does not run yet is on the hidden list', () => {
    for (const slug of editTools) if (!LIVE_EDIT_TOOLS.has(slug)) expect(READY, slug).toContain(slug);
    // and Edit Video (video.edit is not a real tool yet: the engine answers «coming soon»)
    expect(fs.readFileSync('lib/server/gen/engine.ts', 'utf8')).toMatch(/EDIT_VIDEO_REAL = new Set\(\['upscale-video'\]\)/);
    expect(READY).toContain('edit-video');
  });

  it('each hidden key is a real tool, with its own flag', () => {
    for (const slug of READY) expect(getTool(slug), slug).toBeTruthy();
    expect(new Set(Object.values(READY_FLAGS)).size).toBe(READY.length);
  });

  it('the real site hides them until their flag is on; the browser knows the flags', async () => {
    expect((await hiddenTools()).sort()).toEqual([...READY].sort());
    for (const slug of READY) expect(notReady(slug, undefined)).toBe(true); // catalog still loading: hidden
    state.on.add(READY_FLAGS.stabilize);
    expect(await hiddenTools()).not.toContain('stabilize');
    expect(notReady('stabilize', { [READY_FLAGS.stabilize]: true })).toBe(false);
    expect((await shownTools()).map((t) => t.slug)).toContain('stabilize');
    for (const k of Object.values(READY_FLAGS)) expect(PUBLIC_FLAGS as readonly string[]).toContain(k);
  });

  it('ready tools are never hidden, and the demo site shows everything', async () => {
    for (const t of tools) if (!READY.includes(t.slug)) expect(notReady(t.slug, undefined), t.slug).toBe(false);
    state.real = false;
    expect(await hiddenTools()).toEqual([]);
    expect(notReady('edit-video', undefined)).toBe(false);
  });

  it('llms.txt, pricing.md and the tool lines leave hidden tools out', async () => {
    const [txt, md] = await Promise.all([llmsText(origin), pricingMarkdown(origin)]);
    for (const slug of READY) {
      const name = getTool(slug)!.name.en;
      expect(md, name).not.toContain(`[${name}]`);
      expect(md, name).not.toContain(`| ${name} |`);
      expect(txt, name).not.toMatch(new RegExp(`[:,] ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(,|$)`, 'm'));
    }
    expect(md).toContain('[Lip Sync]');
    expect(md).toContain('Upscale Video');
    const about = publicPages(await hiddenTools()).find((p) => p.path === '/tools/edit')!.about.en;
    expect(about).not.toMatch(/Stabilize|Color Grade|Reframe|Compress/);
    expect(about).toMatch(/Upscale Image/);
  });

  it('every place that lists tools filters the hidden ones', () => {
    const uses: [string, RegExp][] = [
      ['app/[locale]/(marketing)/(pages)/tools/page.tsx', /hiddenTools\(\)/],
      ['app/[locale]/(marketing)/(pages)/tools/[category]/page.tsx', /hiddenTools\(\)/],
      ['app/[locale]/(marketing)/home-more.tsx', /hiddenTools\(\)/],
      ['components/edit/edit-hub.tsx', /hiddenTools\(\)/],
      ['app/[locale]/app/edit/[tool]/page.tsx', /hiddenTools\(\)\)\.includes\(tool\)\) notFound\(\)/],
      ['components/edit/edit-studio.tsx', /notReady\(x, flags\)/],
      ['components/library/app-home.tsx', /notReady\(x\.slug, flags\)/],
      ['components/layout/command-menu.tsx', /notReady\(tool\.slug, flags\)/],
      ['components/video/video-studio.tsx', /notReady\('edit-video', flags\)/],
      ['lib/seo/llms.ts', /hiddenTools\(\)/],
    ];
    for (const [file, re] of uses) expect(fs.readFileSync(file, 'utf8'), file).toMatch(re);
    // nothing else imports the full tool list for customers
    const listers = String(require('node:child_process').execFileSync('grep', ['-rlE', "import \\{[^}]*\\btools\\b[^}]*\\} from '@/lib/catalog/tools'", 'app', 'components', 'lib'])).trim().split('\n').sort();
    expect(listers).toEqual(['components/layout/command-menu.tsx', 'components/library/app-home.tsx', 'components/marketing/tools-directory.tsx', 'lib/seo/llms.ts', 'lib/seo/public-pages.ts', 'lib/server/display-prices.ts', 'lib/server/ready.ts'].sort());
  });

  it('pages about things that do not work yet are hidden everywhere until their flag is on', async () => {
    const paths = Object.keys(READY_PAGES);
    expect((await hiddenPages()).sort()).toEqual([...paths].sort());
    const listed = publicPages([], await hiddenPages()).map((p) => p.path);
    for (const p of paths) expect(listed, p).not.toContain(p);
    const txt = await llmsText(origin);
    for (const p of paths) expect(txt, p).not.toContain(`${origin}/en${p})`);
    expect(pageNotReady('/developers', undefined)).toBe(true); // loading: hidden
    state.on.add(READY_PAGES['/referral']);
    expect(await hiddenPages()).not.toContain('/referral');
    expect(publicPages([], await hiddenPages()).map((p) => p.path)).toContain('/referral');
    state.real = false;
    expect(await hiddenPages()).toEqual([]);
    for (const k of Object.values(READY_PAGES)) expect(PUBLIC_FLAGS as readonly string[]).toContain(k);
  });

  it('the creators form waits for its flag; people apply by email meanwhile', async () => {
    expect(await creatorsApplyOpen()).toBe(false);
    state.on.add(CREATORS_APPLY_FLAG);
    expect(await creatorsApplyOpen()).toBe(true);
    expect(fs.readFileSync('app/[locale]/(marketing)/(pages)/creators/page.tsx', 'utf8')).toMatch(/applyOpen \? <CreatorApplyForm \/> :/);
  });

  it('every flag is in the migration, off', () => {
    const sql = ['20261223170000_ready_flags.sql', '20261223200000_ready_boost.sql', '20261224010000_ready_plan_lines.sql'].map((f) => fs.readFileSync(`supabase/migrations/${f}`, 'utf8')).join('\n');
    for (const k of ALL_READY_FLAGS) expect(sql, k).toMatch(new RegExp(`\\('${k.replace('.', '\\.')}', '[^']+', false, 0\\)`));
  });

  it('hidden pages get no page, link or button', () => {
    const uses: [string, RegExp][] = [
      ['app/[locale]/(marketing)/(pages)/developers/page.tsx', /includes\('\/developers'\)\) notFound\(\)/],
      ['app/[locale]/(marketing)/(pages)/referral/page.tsx', /includes\('\/referral'\)\) notFound\(\)/],
      ['app/[locale]/(marketing)/(pages)/help/[slug]/page.tsx', /hiddenPages\(\)\)\.includes\(`\/help\/\$\{slug\}`\)\) notFound\(\)/],
      ['app/[locale]/(marketing)/(pages)/help/page.tsx', /hiddenPages\(\)/],
      ['app/[locale]/(marketing)/(pages)/enterprise/page.tsx', /apiLive \?/],
      ['components/layout/footer.tsx', /!hidden\.includes\(it\.href\)/],
      ['app/sitemap.ts', /hiddenPages\(\)/],
      ['lib/seo/llms.ts', /hiddenPages\(\)/],
      ['components/marketing/pricing/plan-cards.tsx', /apiOpen \?/],
      ['app/[locale]/(marketing)/(pages)/pricing/page.tsx', /includes\('\/developers'\) \? \['apiAccess'\]/],
    ];
    for (const [file, re] of uses) expect(fs.readFileSync(file, 'utf8'), file).toMatch(re);
  });

  it('while payments are off no buy button shows (each one is behind payments.live)', () => {
    const uses: [string, RegExp][] = [
      ['components/layout/app-header.tsx', /canPay && \(/],
      ['components/layout/user-menu.tsx', /canPay \? <>/],
      ['components/settings/credits-section.tsx', /canPay \? <Button variant="primary" onClick=\{\(\) => openModal\('topup'\)\}/],
      ['components/settings/billing-section.tsx', /!canPay \? null :/],
      ['components/settings/defaults-section.tsx', /watermarkLocked && canPay/],
      ['components/library/app-home.tsx', /canPay \? \(/],
      ['components/editor/video-editor.tsx', /< quote\.total && canPay/],
      ['components/studio/generate-button.tsx', /canPay \? t\('getCredits'\) : t\('notEnough'\)/],
      ['components/credits/topup-dialog.tsx', /\{live \? <Button variant="primary" onClick=\{buy\}/],
      ['components/credits/upgrade-dialog.tsx', /live \|\| current \?/],
      ['components/marketing/pricing/plan-cards.tsx', /PaymentsClosedNote/],
      ['components/marketing/pricing/topup-packs.tsx', /!live \? null :/],
    ];
    for (const [file, re] of uses) expect(fs.readFileSync(file, 'utf8'), file).toMatch(re);
    // no disabled «soon» buy buttons left
    for (const f of ['components/credits/topup-dialog.tsx', 'components/credits/upgrade-dialog.tsx', 'components/marketing/pricing/plan-cards.tsx', 'components/marketing/pricing/topup-packs.tsx'])
      expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/t\('soon'\)|tp\('soon'\)|tp\('topup\.soon'\)/);
  });
});

describe('priority queue (Boost)', () => {
  it('real providers have no priority lane: the plan line is hidden behind ready.boost everywhere it shows', async () => {
    const { BOOST_FLAG, boostNotReady } = await import('@/config/availability');
    expect(BOOST_FLAG).toBe('ready.boost');
    expect(boostNotReady({})).toBe(true);
    expect(boostNotReady({ 'ready.boost': true })).toBe(false);
    expect(fs.readFileSync('components/marketing/pricing/plan-cards.tsx', 'utf8')).toMatch(/boostOpen \? <Feature ok=\{p\.boostSpeed\}>/);
    expect(fs.readFileSync('components/credits/upgrade-dialog.tsx', 'utf8')).toMatch(/boostOpen \? <li/);
    expect(fs.readFileSync('components/layout/user-menu.tsx', 'utf8')).toMatch(/boostOpen \? <MenuItem onSelect=\{\(\) => openModal\('boost'\)\}/);
    expect(fs.readFileSync('app/[locale]/(marketing)/(pages)/pricing/page.tsx', 'utf8')).toMatch(/boostNotReady\(flags\) \? \['boostSpeed'\]/);
    expect(fs.readFileSync('app/api/catalog/route.ts', 'utf8')).toMatch(/BOOST_FLAG,/);
    // pricing.md has no boost column
    expect(fs.readFileSync('lib/seo/llms.ts', 'utf8')).not.toMatch(/Priority queue|Boost speed|boostSpeed/);
  });
});

describe('video studio how-it-works while some edits are hidden', () => {
  it('step 2 lists only the open edits, in both languages', () => {
    const src = fs.readFileSync('components/video/video-studio.tsx', 'utf8');
    expect(src).toMatch(/editOps\.length < EDIT_OPS\.length\s*\n?\s*\? t\('how\.edit\.2\.bodyOps'/);
    for (const l of ['en', 'ar']) {
      const m = JSON.parse(fs.readFileSync(`messages/${l}/video.json`, 'utf8'));
      expect(m.how.edit['2'].bodyOps).toContain('{ops}');
      expect(typeof m.listSep).toBe('string');
    }
  });
});

describe('plan lines not built yet: 🔒 «coming soon»', () => {
  it('team seats and priority support show «coming soon» until their flag is on; nothing is removed', async () => {
    const { PLAN_SOON_FLAGS, planLineSoon, ALL_READY_FLAGS } = await import('@/config/availability');
    expect(PLAN_SOON_FLAGS).toEqual({ teamSeats: 'ready.team_seats', prioritySupport: 'ready.priority_support' });
    for (const k of Object.values(PLAN_SOON_FLAGS)) expect(ALL_READY_FLAGS).toContain(k);
    expect(planLineSoon('teamSeats', {})).toBe(true);
    expect(planLineSoon('prioritySupport', undefined)).toBe(true);
    expect(planLineSoon('teamSeats', { 'ready.team_seats': true })).toBe(false);
    expect(planLineSoon('monthlyCredits', {})).toBe(false);
    const cards = fs.readFileSync('components/marketing/pricing/plan-cards.tsx', 'utf8');
    expect(cards).toMatch(/planLineSoon\('teamSeats', flags\)\s*\? <SoonFeature/);
    expect(fs.readFileSync('app/[locale]/(marketing)/(pages)/pricing/page.tsx', 'utf8')).toMatch(/<ComparisonTable hide=\{hideRows\} soon=\{soonRows\} \/>/);
    expect(fs.readFileSync('app/api/catalog/route.ts', 'utf8')).toMatch(/\.\.\.Object\.values\(PLAN_SOON_FLAGS\)/);
    // the Business tagline promises only what works
    const { plans } = await import('@/config/plans');
    expect(JSON.stringify(plans.find((p) => p.id === 'business')!.tagline)).not.toMatch(/shared credits|رصيد مشترك/i);
  });
});
