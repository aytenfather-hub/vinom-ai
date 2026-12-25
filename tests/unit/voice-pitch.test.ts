import { describe, expect, it } from 'vitest';
import { genderOfPitch, pitchStats } from '@/lib/catalog/voice-pitch';

/** a voiced-like tone: fundamental + 3 harmonics, with pauses, so the analysis sees speech-like frames */
function voice(f0: number, sec: number, sr = 16000): Int16Array {
  const out = new Int16Array(Math.floor(sec * sr));
  for (let i = 0; i < out.length; i++) {
    const t = i / sr;
    const on = Math.floor(t / 0.5) % 3 !== 2; // 1 s on, 0.5 s pause
    const v = on ? Math.sin(2 * Math.PI * f0 * t) + 0.5 * Math.sin(4 * Math.PI * f0 * t) + 0.3 * Math.sin(6 * Math.PI * f0 * t) + 0.2 * Math.sin(8 * Math.PI * f0 * t) : 0;
    out[i] = Math.round(v * 6000);
  }
  return out;
}

describe('voice pitch → gender (dubbing keeps the speaker’s gender)', () => {
  it('reads a 120 Hz voice as a man and a 210 Hz voice as a woman', () => {
    const m = pitchStats(voice(120, 4));
    expect(m.gender).toBe('male');
    expect(Math.abs((m.f0 ?? 0) - 120)).toBeLessThan(6);
    const f = pitchStats(voice(210, 4));
    expect(f.gender).toBe('female');
    expect(Math.abs((f.f0 ?? 0) - 210)).toBeLessThan(8);
  });
  it('does not call the 170–180 Hz band, silence, or too little speech', () => {
    expect(pitchStats(voice(175, 4)).gender).toBeNull();
    expect(pitchStats(new Int16Array(16000 * 3)).gender).toBeNull();
    expect(genderOfPitch(120, 0.5)).toBeNull();
    expect(genderOfPitch(120, 2)).toBe('male');
    expect(genderOfPitch(220, 2)).toBe('female');
  });
});

import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { vinomVoices } from '@/components/audio/audio-data';
import { DUB_LIBRARY_VOICES, pickDubVoice, ageOfPitch, dubAccent, dubIsShort } from '@/lib/catalog/dub-voice';

function decode(file: string): Int16Array {
  const raw = execFileSync(ffmpeg.path, ['-v', 'error', '-i', file, '-t', '40', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], { maxBuffer: 64 * 1024 * 1024 });
  return new Int16Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 2));
}

describe('real voices: every library voice reads as its own gender', () => {
  for (const v of vinomVoices) {
    it(`${v.id} → ${v.gender}`, () => {
      const r = pitchStats(decode(join(process.cwd(), 'public', v.vinom!.sample)));
      expect(r.gender).toBe(v.gender);
      expect(r.voicedSec).toBeGreaterThan(3);
    });
  }
});

describe('library fallback voice: same gender, target dialect, approximate age — never random', () => {
  it('knows exactly our 20 voices, with the gender the studio shows', () => {
    expect(DUB_LIBRARY_VOICES.sort()).toEqual(vinomVoices.map((v) => v.id).sort());
    for (const id of DUB_LIBRARY_VOICES) {
      expect(pickDubVoice('ar-gulf', vinomVoices.find((v) => v.id === id)!.gender as 'male' | 'female', 150)).toBeTruthy();
    }
  });
  it('Gulf Arabic: a man gets a Gulf man, a woman a Gulf woman', () => {
    expect(['vn-hamdan', 'vn-bader']).toContain(pickDubVoice('ar-gulf', 'male', 130));
    expect(pickDubVoice('ar-gulf', 'male', 160)).toBe('vn-bader'); // younger
    expect(pickDubVoice('ar-gulf', 'female', 220)).toBe('vn-reem');
  });
  it('English: same gender, US voices for en-us, UK for en-gb', () => {
    const g = (id: string) => vinomVoices.find((v) => v.id === id)!;
    for (const [t, d] of [['en-us', 'us'], ['en-gb', 'uk']] as const) {
      for (const sex of ['male', 'female'] as const) {
        for (const f0 of [100, 125, 150, 185, 215, 250]) {
          const v = g(pickDubVoice(t, sex, f0));
          expect(v.gender).toBe(sex);
          expect(v.lang).toBe('en');
          if (!(t === 'en-gb' && v.vinom && v.id === 'vn-kai')) expect(v.dialect).toBe(d);
        }
      }
    }
  });
  it('dialects without a voice of that gender fall to the nearest one, still the same gender', () => {
    expect(pickDubVoice('ar-sudanese', 'female', 220)).toBe('vn-rana');
    expect(pickDubVoice('ar-maghrebi', 'male', 120)).toBe('vn-tariq');
    const fr = pickDubVoice('fr', 'female', 220);
    expect(vinomVoices.find((v) => v.id === fr)!.gender).toBe('female');
  });
  it('age is approximate by pitch; accent hint and short-clip notice', () => {
    expect(ageOfPitch('male', 100)).toBe('mature');
    expect(ageOfPitch('male', 160)).toBe('young');
    expect(ageOfPitch('female', 250)).toBe('young');
    expect(dubAccent('ar-gulf')).toBe('gulf');
    expect(dubAccent('en-us')).toBe('american');
    expect(dubAccent('ar-msa')).toBeNull(); // the API refuses an MSA hint: plain Arabic
    expect(dubAccent('fr')).toBeNull();
    expect(dubIsShort(5.1)).toBe(true);
    expect(dubIsShort(12)).toBe(false);
    expect(dubIsShort(0)).toBe(false);
  });
});
