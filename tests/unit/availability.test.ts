import { afterEach, describe, expect, it, vi } from 'vitest';
import { editToolSoon, sectionSoon } from '@/config/availability';

afterEach(() => vi.unstubAllEnvs());

describe('«soon» tags follow the data mode', () => {
  it('real data: unbuilt sections and edit tools are tagged, live ones are not', () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_x');
    for (const s of ['/app/film/abc', '/app/marketing/projects/x', '/app/marketing/ad-reference']) expect(sectionSoon(s), s).toBe(true);
    for (const s of ['/app/image', '/app/agent', '/app/projects', '/app/marketingx', '/app/apps', '/app/apps/headshot', '/app/characters', '/app/characters/new', '/app/marketing', '/app/marketing/url-to-ad', '/app/marketing/generations']) expect(sectionSoon(s), s).toBe(false);
    expect(editToolSoon('upscale-image')).toBe(false);
    expect(editToolSoon('remove-bg')).toBe(false);
    expect(editToolSoon('inpaint')).toBe(false);
    expect(editToolSoon('outpaint')).toBe(false);
    expect(editToolSoon('upscale-video')).toBe(false);
    expect(editToolSoon('relight')).toBe(false);
    expect(editToolSoon('stabilize')).toBe(true);
  });
  it('demo shows everything untagged', () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', 'true');
    expect(sectionSoon('/app/marketing')).toBe(false);
    expect(editToolSoon('inpaint')).toBe(false);
  });
});
