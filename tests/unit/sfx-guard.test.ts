import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sfxIdeas } from '@/components/audio/audio-data';
import { hasSpeech, isPlainEnglish, SFX_IDEA_EN, SFX_IDEA_LABELS, SFX_NO_SPEECH, sfxIdeaFor, sfxProviderText, spokenWords } from '@/lib/catalog/sfx';
import { run } from '@/lib/server/gen/elevenlabs';
import { ProviderError, type GenRequest, type Route } from '@/lib/server/gen/types';
import { localizeServerMessage } from '@/lib/api/server-messages';

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');

describe('sound effects: what the sound model reads', () => {
  it('has a fixed English description for every example chip, in both languages', () => {
    const ar = JSON.parse(read('messages/ar/audio.json')).sfxIdea, en = JSON.parse(read('messages/en/audio.json')).sfxIdea;
    expect(Object.keys(SFX_IDEA_EN).sort()).toEqual([...sfxIdeas].sort());
    for (const k of sfxIdeas) {
      expect(SFX_IDEA_LABELS[k], k).toEqual({ ar: ar[k], en: en[k] }); // the chip text the studio puts in the box
      expect(sfxIdeaFor(ar[k]), k).toBe(k);
      expect(sfxIdeaFor(en[k]), k).toBe(k);
      expect(isPlainEnglish(SFX_IDEA_EN[k]), k).toBe(true);
    }
  });
  it('matches the chip text loosely and nothing else', () => {
    expect(sfxIdeaFor('  تنبيه  تطبيق ناعم. ')).toBe('notification');
    expect(sfxIdeaFor('انتقال سريع ووش')).toBe('whoosh');
    expect(sfxIdeaFor('SOFT APP NOTIFICATION')).toBe('notification');
    expect(sfxIdeaFor('تنبيه تطبيق ناعم مع صدى')).toBeNull();
    expect(sfxIdeaFor('رعد بعيد')).toBeNull();
  });
  it('tells English from Arabic and mixed text', () => {
    expect(isPlainEnglish('Glass breaking on tiles, 2 s')).toBe(true);
    expect(isPlainEnglish('تنبيه تطبيق ناعم')).toBe(false);
    expect(isPlainEnglish('whoosh سريع')).toBe(false);
    expect(isPlainEnglish('123')).toBe(false);
  });
  it('always ends with the no-speech line', () => {
    expect(SFX_NO_SPEECH).toMatch(/no speech, no voice, no words/);
    expect(sfxProviderText('A door creak.  ')).toBe(`A door creak. ${SFX_NO_SPEECH}`);
    expect(sfxProviderText('x'.repeat(2000)).length).toBeLessThanOrEqual(1000);
  });
});

describe('sound effects: hearing speech (Scribe words)', () => {
  it('flags the live bug: the description read aloud', () => {
    const w = [{ text: 'تنبيه', type: 'word' }, { text: ' ', type: 'spacing' }, { text: 'تطبيق', type: 'word' }, { text: ' ', type: 'spacing' }, { text: 'ناعم', type: 'word' }];
    expect(hasSpeech(w)).toBe(true);
    expect(spokenWords(w)).toEqual(['تنبيه', 'تطبيق', 'ناعم']);
  });
  it('does not flag sounds Scribe tags as events, or one shout', () => {
    expect(hasSpeech([{ text: '[door creaking]', type: 'audio_event' }])).toBe(false);
    expect(hasSpeech([{ text: '[cheering]', type: 'audio_event' }, { text: 'Goal!', type: 'word' }])).toBe(false);
    expect(hasSpeech([{ text: '...', type: 'word' }, { text: '!', type: 'word' }])).toBe(false);
    expect(hasSpeech([])).toBe(false);
  });
});

describe('sound effects: the adapter checks and remakes', () => {
  const route: Route = { model: 'eleven-sfx', provider: 'elevenlabs', providerModel: 'eleven_text_to_sound_v2', providerModelWithImage: null, priority: 0, versioned: false };
  const req = (params: Record<string, unknown> = {}): GenRequest => ({ generationId: 'g1', tool: 'audio.sfx', model: 'eleven-sfx', kind: 'audio', prompt: `Soft chime. ${SFX_NO_SPEECH}`, params: { duration: 3, speechGuard: true, sfxSource: 'idea', ...params }, inputs: [] });
  const audio = () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/mpeg', 'character-cost': '30' } });
  const heard = (words: string[]) => new Response(JSON.stringify({ words: words.map((text) => ({ text, type: 'word' })) }), { status: 200, headers: { 'character-cost': '1' } });
  const quiet = () => new Response(JSON.stringify({ words: [{ text: '[chime]', type: 'audio_event' }] }), { status: 200, headers: { 'character-cost': '1' } });
  let calls: string[];
  const stub = (answers: (() => Response)[]) => {
    calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      calls.push(String(url).includes('speech-to-text') ? 'scribe' : 'sfx');
      if (String(url).includes('sound-generation')) expect(JSON.parse(String(init.body)).text).toContain(SFX_NO_SPEECH);
      const next = answers.shift();
      if (!next) throw new Error('unexpected call');
      return next();
    }));
  };
  beforeEach(() => vi.stubEnv('ELEVENLABS_API_KEY', 'test-key'));
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('clean on the first try: one sound, one check, costs counted', async () => {
    stub([audio, quiet]);
    const r = await run(route, req());
    expect(calls).toEqual(['sfx', 'scribe']);
    expect(r.mode === 'sync' && r.files).toHaveLength(1);
    expect(r.credits).toBe(31);
    expect(r.meta).toMatchObject({ speechRetries: 0, sfxSource: 'idea' });
  });
  it('speech once: remakes it (no charge to the user) and delivers the clean one', async () => {
    stub([audio, () => heard(['soft', 'app', 'notification']), audio, quiet]);
    const r = await run(route, req());
    expect(calls).toEqual(['sfx', 'scribe', 'sfx', 'scribe']);
    expect(r.mode === 'sync' && r.files).toHaveLength(1);
    expect(r.meta).toMatchObject({ speechRetries: 1 });
  });
  it('speech twice: fails with the clear message, so the engine refunds', async () => {
    stub([audio, () => heard(['a', 'b', 'c']), audio, () => heard(['a', 'b', 'c'])]);
    const err = await run(route, req()).catch((e) => e);
    expect(err).toBeInstanceOf(ProviderError);
    expect(err.kind).toBe('invalid_input'); // no other provider is tried
    expect(err.message.startsWith('sfx_speech')).toBe(true);
  });
  it('the check itself fails: delivers (the description already forbids speech) and notes it', async () => {
    stub([audio, () => new Response('busy', { status: 503 })]);
    const r = await run(route, req());
    expect(r.mode === 'sync' && r.files).toHaveLength(1);
    expect(r.meta).toMatchObject({ speechUnchecked: 1 });
  });
  it('switch off: no check at all, the words go as before', async () => {
    stub([audio]);
    const r = await run(route, { ...req(), params: { duration: 3 } });
    expect(calls).toEqual(['sfx']);
    expect(r.meta).not.toHaveProperty('speechRetries');
  });
});

describe('sound effects: wiring', () => {
  const engine = read('lib/server/gen/engine.ts');
  it('describes the sound after the reply and only behind the switch', () => {
    expect(engine).toMatch(/featureOn\('audio\.sfx_guard'\)/);
    expect(engine).toMatch(/req\.params\.speechGuard === true[\s\S]{0,120}sfxProviderPrompt/);
  });
  it('shows a clear refund message in both languages', () => {
    const en = engine.match(/'(We could not make this sound without spoken words\.[^']+)'/)?.[1];
    expect(en).toBeTruthy();
    expect(localizeServerMessage(en!, 'ar')).toMatch(/بدون كلام.*رجّعنا رصيدك/);
  });
  it('adds the switch in an additive migration, on', () => {
    const sql = read('supabase/migrations/20261224040000_sfx_guard.sql');
    expect(sql).toMatch(/'audio\.sfx_guard', '[^']*', true, 100\)/);
    expect(sql).toMatch(/on conflict \(key\) do nothing/);
    expect(sql).not.toMatch(/\b(drop|delete|truncate|update)\b/i);
  });
});
