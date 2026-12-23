import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { dialectLang, legacyVoices, speechLangs, vinomVoices, visibleVoices, voices } from '@/components/audio/audio-data';
import { dubLangCode } from '@/lib/catalog/dub';

const map = fs.readFileSync(path.join(process.cwd(), 'lib/server/gen/elevenlabs.ts'), 'utf8');
const pub = (p: string) => path.join(process.cwd(), 'public', p);

describe('VINOM voices', () => {
  it('has 10 Arabic and 10 English voices, VINOM picks first', () => {
    expect(vinomVoices).toHaveLength(20);
    expect(vinomVoices.filter((v) => v.lang === 'ar')).toHaveLength(10);
    expect(vinomVoices.filter((v) => v.lang === 'en')).toHaveLength(10);
    expect(voices.slice(0, 20)).toEqual(vinomVoices);
    expect(new Set(voices.map((v) => v.id)).size).toBe(voices.length);
  });
  it('keeps every earlier voice (nothing deleted) and shows them only with the switch off', () => {
    expect(legacyVoices.map((v) => v.id)).toEqual(['noura', 'saeed', 'layla', 'karim', 'mona', 'hassan', 'faisal', 'huda', 'yasmine', 'ava', 'leo', 'maya', 'theo']);
    expect(visibleVoices(true)).toEqual(vinomVoices);
    expect(visibleVoices(false)).toEqual(legacyVoices);
  });
  it('maps every voice to an ElevenLabs voice on the server', () => {
    for (const v of voices) expect(map, v.id).toMatch(new RegExp(`'?${v.id}'?: '[A-Za-z0-9]{20}'`));
  });
  it('ships a real sample and a light portrait for each VINOM voice', () => {
    for (const v of vinomVoices) {
      const sample = pub(v.vinom!.sample), portrait = pub(v.vinom!.portrait);
      expect(fs.existsSync(sample), v.vinom!.sample).toBe(true);
      expect(fs.statSync(sample).size).toBeGreaterThan(100_000);
      expect(fs.readFileSync(portrait).subarray(8, 12).toString()).toBe('WEBP');
      expect(fs.statSync(portrait).size).toBeLessThan(25_000);
      expect(v.vinom!.sec).toBeGreaterThan(15);
      expect(v.vinom!.sample.startsWith('/samples/')).toBe(true); // immutable cache + outside the locale router
    }
  });
  it('gives every dialect a speech language that dubbing understands', () => {
    for (const v of voices) {
      const lang = dialectLang[v.dialect];
      expect((speechLangs as readonly string[]).includes(lang), v.dialect).toBe(true);
      expect(dubLangCode(lang)).toBe(v.lang);
    }
  });
});
