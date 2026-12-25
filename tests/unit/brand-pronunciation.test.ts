import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/env', () => ({ serverSecret: () => 'test-key' }));

import { labSpeak } from '@/lib/server/gen/elevenlabs';
import { PRONUNCIATION_DICTIONARIES, dictionaryRefused, withPronunciation } from '@/lib/server/gen/pronunciation';
import { BRAND_KEYTERMS, projectTarget, soundtrackArgs, useDubProject } from '@/lib/server/gen/dub-project';
import type { GenRequest } from '@/lib/server/gen/types';

const dubReq = (targetLang: string, keepBackground = true) => ({ params: { targetLang, keepBackground } }) as unknown as GenRequest;

describe('VINOM pronunciation dictionary (text to speech)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('adds our dictionary (latest version, no pinned version) only when the flag is on', () => {
    expect(withPronunciation({ text: 'x' }, false)).toEqual({ text: 'x' });
    const on = withPronunciation({ text: 'x' }, true);
    expect(on.pronunciation_dictionary_locators).toEqual([{ pronunciation_dictionary_id: PRONUNCIATION_DICTIONARIES[0].pronunciation_dictionary_id }]);
    expect(JSON.stringify(on)).not.toContain('version_id');
  });

  it('a refusal about the dictionary is told apart from other refusals', () => {
    expect(dictionaryRefused(400, 'pronunciation dictionary not found')).toBe(true);
    expect(dictionaryRefused(403, 'no access to pronunciation_dictionary')).toBe(true);
    expect(dictionaryRefused(400, 'text too long')).toBe(false);
    expect(dictionaryRefused(500, 'pronunciation')).toBe(false);
  });

  it('sends the dictionary, and if ElevenLabs refuses it, speaks the same text without it (the customer still gets audio)', async () => {
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      const b = JSON.parse(String(init.body));
      bodies.push(b);
      if (b.pronunciation_dictionary_locators) return new Response(JSON.stringify({ detail: { message: 'pronunciation dictionary not found' } }), { status: 404 });
      return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/mpeg', 'character-cost': '12' } });
    }));
    const r = await labSpeak('vn-marcus', 'Welcome to VINOM.', 'eleven_flash_v2_5', true);
    expect(r.dictionary).toBe('refused');
    expect(r.bytes.length).toBe(3);
    expect(bodies).toHaveLength(2);
    expect(bodies[0].pronunciation_dictionary_locators).toBeTruthy();
    expect(bodies[1].pronunciation_dictionary_locators).toBeUndefined();
    expect(bodies[1].text).toBe('Welcome to VINOM.');
  });

  it('with the dictionary accepted, one call, marked applied; flag off sends no dictionary', async () => {
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => { bodies.push(JSON.parse(String(init.body))); return new Response(new Uint8Array([9]), { headers: { 'content-type': 'audio/mpeg' } }); }));
    expect((await labSpeak('vn-hamdan', 'أنا من فينوم', 'eleven_v3', true)).dictionary).toBe('applied');
    expect((await labSpeak('vn-hamdan', 'أنا من فينوم', 'eleven_v3', false)).dictionary).toBe('off');
    expect(bodies[0].pronunciation_dictionary_locators).toBeTruthy();
    expect(bodies[1].pronunciation_dictionary_locators).toBeUndefined();
  });
});

describe('dubbing with protected key terms (dubbing projects)', () => {
  it('protects the brand name', () => expect(BRAND_KEYTERMS).toContain('VINOM'));

  it('is used for Latin-script targets with the background kept; Arabic targets keep the accent-aware call', () => {
    expect(useDubProject(dubReq('en-us'))).toBe(true);
    expect(useDubProject(dubReq('fr'))).toBe(true);
    expect(useDubProject(dubReq('ar-gulf'))).toBe(false);
    expect(useDubProject(dubReq('ar-egyptian'))).toBe(false);
    expect(useDubProject(dubReq('en-us', false))).toBe(false); // a project always keeps the background
    expect(useDubProject(dubReq('xx'))).toBe(false);
  });

  it('maps our dialects to BCP-47 tags, with the base language to fall back on', () => {
    expect(projectTarget('en-us')).toEqual({ tag: 'en-US', base: 'en' });
    expect(projectTarget('en-gb')).toEqual({ tag: 'en-GB', base: 'en' });
    expect(projectTarget('de')).toEqual({ tag: 'de', base: 'de' });
    expect(projectTarget('ar-gulf')).toBeNull();
  });

  it('puts the dubbed soundtrack on the original picture without re-encoding it; audio-only input → MP3', () => {
    const v = soundtrackArgs('in', 'dub.flac', 'out.mp4', true);
    expect(v.join(' ')).toContain('-map 0:v:0 -map 1:a:0 -c:v copy');
    expect(v).toContain('-shortest');
    const a = soundtrackArgs('in', 'dub.flac', 'out.mp3', false);
    expect(a).toContain('libmp3lame');
    expect(a).not.toContain('0:v:0');
  });
});
