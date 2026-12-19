import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/admin', () => ({ createServiceClient: () => ({}) }));
const { BrandKitInput, brandLine } = await import('@/lib/server/brain');
const { fonts, fontPairs, getFont } = await import('@/lib/fonts/catalog');

describe('brand kit', () => {
  it('accepts a valid kit and fills defaults', () => {
    const k = BrandKitInput.parse({ name: 'Fruit', colors: ['#ff8800'], headingFont: 'cairo' });
    expect(k).toMatchObject({ name: 'Fruit', colors: ['#ff8800'], headingFont: 'cairo', bodyFont: null, useInPrompts: true });
  });
  it('rejects bad colours, unknown fonts, too many colours, a non-uuid logo', () => {
    expect(BrandKitInput.safeParse({ colors: ['red'] }).success).toBe(false);
    expect(BrandKitInput.safeParse({ headingFont: 'comic-sans' }).success).toBe(false);
    expect(BrandKitInput.safeParse({ colors: Array(7).fill('#000000') }).success).toBe(false);
    expect(BrandKitInput.safeParse({ logoAssetId: '../x' }).success).toBe(false);
  });
  it('brand line: data only, empty when off or empty', () => {
    const k = BrandKitInput.parse({ name: 'Fruit', colors: ['#ff8800'], tone: 'warm', headingFont: 'el-messiri' });
    expect(brandLine(k)).toBe('brand name: Fruit; brand colours: #ff8800; tone: warm; type style like El Messiri');
    expect(brandLine({ ...k, useInPrompts: false })).toBe('');
    expect(brandLine(BrandKitInput.parse({}))).toBe('');
  });
});

describe('font library', () => {
  it('has the 16 Arabic + 8 English families asked for, unique ids', () => {
    expect(fonts.filter((f) => f.script === 'arabic')).toHaveLength(16);
    expect(fonts.filter((f) => f.script === 'latin')).toHaveLength(8);
    expect(new Set(fonts.map((f) => f.id)).size).toBe(fonts.length);
  });
  it('every pair points to real fonts (Arabic heading)', () => {
    for (const p of fontPairs) {
      expect(getFont(p.heading)?.script).toBe('arabic');
      expect(getFont(p.body)).toBeTruthy();
    }
  });
});
