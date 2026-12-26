import { describe, expect, it, vi, beforeEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { FlagEntry } from '@/lib/server/flags';

// the flag table the server reads, set per case
let table = new Map<string, FlagEntry>();
vi.mock('@/lib/server/flags', () => ({ flagMap: async () => table, invalidateFlags: () => {}, userFlagKeys: async (id: string) => [...table].filter(([, f]) => !f.enabled && f.users?.has(id)).map(([k]) => k) }));

const { FILM_USER_FLAGS } = await import('@/config/film-flags');
const { filmFlagCheck, filmFlagsFor, filmAudioAllowed, filmSfxAllowed } = await import('@/lib/server/film-flags');
const { filmEditOn } = await import('@/lib/server/film-render');
const { liveOrAdmin } = await import('@/lib/server/gen/characters-gate');
const { filmFeatureFrom } = await import('@/components/film/use-film-feature');
const { PUBLIC_FLAGS } = await import('@/app/api/catalog/route');
const { userFlagKeys } = await import('@/lib/server/flags');

const ROOT = join(__dirname, '..', '..');
const user = (role: 'admin' | 'user', id = 'u-1') => ({ id, role, email: 'x@y.z', name: 'x' }) as never;
const off = (): FlagEntry => ({ enabled: false, pct: 0 });

/** every case the switches can be in: closed, open to all, the rollout share, one account on the list, studio closed */
const CASES: { name: string; build: (k: string) => Map<string, FlagEntry> }[] = [
  { name: 'everything off', build: () => new Map<string, FlagEntry>(FILM_USER_FLAGS.map((k) => [k, off()])).set('film.live', off()) },
  { name: 'flag on for everyone', build: (k) => new Map<string, FlagEntry>(FILM_USER_FLAGS.map((x) => [x, off()])).set(k, { enabled: true, pct: 0 }).set('film.live', { enabled: true, pct: 0 }) },
  { name: 'rollout 100%', build: (k) => new Map<string, FlagEntry>(FILM_USER_FLAGS.map((x) => [x, off()])).set(k, { enabled: false, pct: 100 }).set('film.live', { enabled: true, pct: 0 }) },
  { name: 'this account on the list', build: (k) => new Map<string, FlagEntry>(FILM_USER_FLAGS.map((x) => [x, off()])).set(k, { enabled: false, pct: 0, users: new Set(['u-1']) }).set('film.live', { enabled: false, pct: 0, users: new Set(['u-1']) }) },
  { name: 'another account on the list', build: (k) => new Map<string, FlagEntry>(FILM_USER_FLAGS.map((x) => [x, off()])).set(k, { enabled: false, pct: 0, users: new Set(['u-2']) }).set('film.live', { enabled: true, pct: 0 }) },
  { name: 'flag on but the studio closed', build: (k) => new Map<string, FlagEntry>(FILM_USER_FLAGS.map((x) => [x, off()])).set(k, { enabled: true, pct: 0 }).set('film.live', off()) },
];

/** what each API route really asks, read from the code the route runs */
const routeCheck = (k: (typeof FILM_USER_FLAGS)[number]) => (k === 'film.edit' ? filmEditOn : k === 'film.audio' ? filmAudioAllowed : k === 'film.sfx' ? filmSfxAllowed : (u: never) => liveOrAdmin(k, u));

describe('film switches: the browser and the server give the same answer', () => {
  beforeEach(() => { table = new Map(); });

  for (const c of CASES) for (const role of ['admin', 'user'] as const) {
    it(`${c.name} (${role})`, async () => {
      for (const k of FILM_USER_FLAGS) {
        table = c.build(k);
        const u = user(role);
        const server = await routeCheck(k)(u);
        // the browser: /api/me as the real site sends it
        const me = { user: { role }, flags: await userFlagKeys('u-1'), filmFlags: await filmFlagsFor(u) };
        const catalogOn = (PUBLIC_FLAGS as readonly string[]).includes(k) && table.get(k)?.enabled === true;
        expect({ k, browser: filmFeatureFrom(k, me, catalogOn) }).toEqual({ k, browser: server });
        expect(await filmFlagCheck(k)(u)).toBe(server);
      }
    });
  }

  it('the admin sees «اجمع الفيلم» and the server lets the admin join (the staging bug)', async () => {
    table = new Map<string, FlagEntry>(FILM_USER_FLAGS.map((k) => [k, off()])).set('film.live', off());
    const admin = user('admin');
    expect(await filmEditOn(admin)).toBe(true);
    expect(filmFeatureFrom('film.edit', { user: { role: 'admin' }, filmFlags: await filmFlagsFor(admin) }, false)).toBe(true);
  });

  it('a closed switch hides the button for a customer, and the server refuses them', async () => {
    table = new Map<string, FlagEntry>(FILM_USER_FLAGS.map((k) => [k, off()])).set('film.live', { enabled: true, pct: 0 });
    const u = user('user');
    expect(await filmEditOn(u)).toBe(false);
    expect(filmFeatureFrom('film.edit', { user: { role: 'user' }, filmFlags: await filmFlagsFor(u) }, false)).toBe(false);
  });

  it('every film switch has a row in a migration', () => {
    const sql = readdirSync(join(ROOT, 'supabase/migrations')).map((f) => readFileSync(join(ROOT, 'supabase/migrations', f), 'utf8')).join('\n');
    for (const k of FILM_USER_FLAGS) expect(sql, k).toContain(`'${k}'`);
  });

  it('/api/me sends the server answer (filmFlags)', () => {
    const src = readFileSync(join(ROOT, 'lib/server/auth/real.ts'), 'utf8');
    expect(src).toMatch(/filmFlags:\s*await filmFlagsFor\(user\)/);
  });

  it('the server checks film switches only through the shared check (no second rule)', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) files.push(p); } };
    walk(join(ROOT, 'lib/server')); walk(join(ROOT, 'app/api'));
    const bad: string[] = [];
    for (const p of files) {
      const src = readFileSync(p, 'utf8');
      for (const k of FILM_USER_FLAGS) if (new RegExp(`(?:flagOn|featureOn)\\(\\s*'${k.replace('.', '\\.')}'`).test(src)) bad.push(`${p.slice(ROOT.length + 1)}: ${k}`);
    }
    expect(bad).toEqual([]);
  });
});

describe('film API routes read the real data', () => {
  it('every film route is marked real (otherwise the real site answers 503 «coming soon»)', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (f === 'route.ts') files.push(p); } };
    walk(join(ROOT, 'app/api/film'));
    expect(files.length).toBeGreaterThan(3);
    // the old mock «export» works on the demo store only; the real site shows «to the editor» in its place (film.storyboard)
    const DEMO_ONLY = ['app/api/film/projects/[id]/export/route.ts'];
    const editor = readFileSync(join(ROOT, 'components/film/editor.tsx'), 'utf8');
    expect(editor).toMatch(/stepsOn \? \([\s\S]*film-to-editor[\s\S]*\) : \([\s\S]*export-film/);
    const missing: string[] = [];
    for (const p of files) {
      if (DEMO_ONLY.includes(p.slice(ROOT.length + 1))) continue;
      const src = readFileSync(p, 'utf8');
      const handlers = (src.match(/=\s*with(?:User|Admin)\s*(?:<[^>]*>)?\(/g) ?? []).length;
      const real = (src.match(/\},\s*\{\s*real:\s*true\s*\}\s*\);/g) ?? []).length;
      if (handlers !== real) missing.push(`${p.slice(ROOT.length + 1)} (${real}/${handlers})`);
    }
    expect(missing).toEqual([]);
  });
});
