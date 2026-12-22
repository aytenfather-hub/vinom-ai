import { describe, expect, it, vi } from 'vitest';

const real = vi.hoisted(() => ({ on: true }));
vi.mock('@/lib/env', async (orig) => ({ ...(await orig<typeof import('@/lib/env')>()), isRealData: () => real.on }));
const { hiddenSection, staffOnlySection } = await import('@/config/availability');
const { tools } = await import('@/lib/catalog/tools');

describe('staff-only studios (Marketing Studio, Film Studio)', () => {
  it('are hidden from customers on the real site, shown to admins', () => {
    real.on = true;
    for (const href of ['/app/marketing', '/app/marketing/new', '/app/film', '/app/film?x=1']) {
      expect(hiddenSection(href, false)).toBe(true);
      expect(hiddenSection(href, true)).toBe(false);
    }
  });
  it('leave other sections alone', () => {
    real.on = true;
    for (const href of ['/app/image', '/app/video', '/app/marketingx', '/app/filmstrip', '/app/explore']) expect(hiddenSection(href, false)).toBe(false);
  });
  it('the demo site shows everything', () => {
    real.on = false;
    expect(staffOnlySection('/app/film')).toBe(false);
    expect(hiddenSection('/app/marketing', false)).toBe(false);
  });
  it('customer tool lists carry no staff-only studio', () => {
    expect(tools.some((t) => t.href.startsWith('/app/film') || t.href.startsWith('/app/marketing'))).toBe(false);
  });
});
