import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * December 2026: a film made on the real site opened as a 404. Its page read only the in-memory demo store, while the
 * API read Supabase. The same gap was on the project and character pages. On the real site each page now asks the
 * same owner/member check as its API, before the demo store is touched.
 */
const pages = [
  { file: 'app/[locale]/app/film/[id]/page.tsx', real: 'getFilmReal(user, id)', gate: 'filmOpenFor(user)' },
  { file: 'app/[locale]/app/projects/[id]/page.tsx', real: 'projectRoleReal(user.id, id)', gate: '' },
  { file: 'app/[locale]/app/characters/[id]/page.tsx', real: 'getRealCharacter(user.id, id)', gate: 'charactersOn(user)' },
];

describe('detail pages read the real database on the real site', () => {
  for (const p of pages) {
    it(p.file, () => {
      const src = readFileSync(p.file, 'utf8');
      const real = src.indexOf('if (isRealData())');
      expect(real).toBeGreaterThan(0);
      expect(src).toContain(p.real);
      if (p.gate) expect(src).toContain(p.gate);
      expect(real).toBeLessThan(src.indexOf('getDb()')); // the demo store only after the real-site branch
    });
  }
});
