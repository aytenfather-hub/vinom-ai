import { describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ffmpeg from '@ffmpeg-installer/ffmpeg';

vi.mock('@/lib/server/compose/ffmpeg', async () => {
  const { spawn } = await import('node:child_process');
  const ff = (await import('@ffmpeg-installer/ffmpeg')).default;
  return {
    runFfmpeg: (args: string[]) =>
      new Promise<string>((res, rej) => {
        const p = spawn(ff.path, args, { stdio: ['ignore', 'ignore', 'pipe'] });
        let err = '';
        p.stderr.on('data', (d) => { err += d; });
        p.on('exit', (c) => (c === 0 ? res(err) : rej(new Error(err.slice(-400)))));
      }),
  };
});

import { backgroundOf, bestLag, guardDub, voiceDecision } from '@/lib/server/gen/dub-guard';
import { ProviderError, type GenRequest } from '@/lib/server/gen/types';

const pub = (p: string) => join(process.cwd(), 'public', p);
const dir = mkdtempSync(join(tmpdir(), 'dubguard-'));
const ff = (args: string[]) => execFileSync(ffmpeg.path, ['-v', 'error', '-y', ...args]);
/** a still-image talking video: portrait + voice (+ optional background music under it) */
function talk(name: string, portrait: string, voice: string, music?: string): string {
  const out = join(dir, name);
  const base = ['-loop', '1', '-i', pub(portrait), '-i', pub(voice)];
  if (music) ff([...base, '-i', pub(music), '-filter_complex', '[2:a]volume=0.35[m];[1:a][m]amix=inputs=2:duration=first[a]', '-map', '0:v', '-map', '[a]', '-t', '8', '-vf', 'scale=256:256', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', out]);
  else ff([...base, '-t', '8', '-vf', 'scale=256:256', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', out]);
  return out;
}
const mp3 = (src: string, name: string) => {
  const out = join(dir, name);
  ff(['-i', pub(src), '-t', '8', '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k', out]);
  return new Uint8Array(readFileSync(out));
};
const dataUrl = (file: string) => `data:video/mp4;base64,${readFileSync(file).toString('base64')}`;
const audioRes = (b: Uint8Array) => new Response(Buffer.from(b), { status: 200, headers: { 'content-type': 'audio/mpeg' } });
const req = (src: string, target: string, keepBackground: boolean): GenRequest =>
  ({ generationId: 'test-gen', tool: 'audio.dub', model: 'eleven-dub', kind: 'video', prompt: '', params: { targetLang: target, keepBackground, voiceGuard: true }, inputs: [{ kind: 'video', url: src }] }) as unknown as GenRequest;
const IDS = { 'vn-hamdan': 'H', 'vn-bader': 'B', 'vn-reem': 'R', 'vn-marcus': 'M', 'vn-nathan': 'N', 'vn-chloe': 'C', 'vn-claire': 'L', 'vn-graham': 'G', 'vn-tyler': 'T' } as Record<string, string>;

describe('dub voice decision (pure)', () => {
  const m = { f0: 120, voicedSec: 5, gender: 'male' as const };
  const f = { f0: 220, voicedSec: 5, gender: 'female' as const };
  const u = { f0: null, voicedSec: 0, gender: null };
  it('same gender → the cloned voice is delivered as it is', () => expect(voiceDecision(m, m, false)).toEqual({ action: 'kept' }));
  it('other gender → our library voice of the speaker’s gender', () => expect(voiceDecision(m, f, false)).toEqual({ action: 'library', gender: 'male' }));
  it('clone refused → library voice of the speaker’s gender (or the dub’s, if the speaker was unclear)', () => {
    expect(voiceDecision(f, m, true)).toEqual({ action: 'library', gender: 'female' });
    expect(voiceDecision(u, m, true)).toEqual({ action: 'library', gender: 'male' });
  });
  it('a clone that only drifts across the line (151 → 181 Hz, an energetic man) is the same voice → kept', () => {
    expect(voiceDecision({ f0: 151, voicedSec: 2.3, gender: 'male' }, { f0: 181, voicedSec: 2.8, gender: 'female' }, false)).toEqual({ action: 'kept' });
    expect(voiceDecision({ f0: 151, voicedSec: 2.3, gender: 'male' }, { f0: 215, voicedSec: 2.8, gender: 'female' }, false)).toEqual({ action: 'library', gender: 'male' });
  });
  it('speaker too unclear to judge → nothing is forced', () => expect(voiceDecision(u, f, false)).toEqual({ action: 'unchecked' }));
  it('a high male voice (172 Hz) dubbed far higher as a woman → male library voice; a small drift → left alone', () => {
    const edge = { f0: 172, voicedSec: 3, gender: null };
    expect(voiceDecision(edge, { f0: 250, voicedSec: 3, gender: 'female' }, false)).toEqual({ action: 'library', gender: 'male' });
    expect(voiceDecision(edge, { f0: 190, voicedSec: 3, gender: 'female' }, false)).toEqual({ action: 'unchecked' });
    expect(voiceDecision({ f0: 178, voicedSec: 3, gender: null }, { f0: 120, voicedSec: 3, gender: 'male' }, false)).toEqual({ action: 'library', gender: 'female' });
  });
});

describe('alignment and background', () => {
  it('finds a shift between two copies of a signal', () => {
    const a = new Float32Array(44100 * 3);
    for (let i = 0; i < a.length; i++) a[i] = Math.sin(i / 7) * Math.sin(i / 3000) + 0.3 * Math.sin(i / 51);
    const b = new Float32Array(a.length);
    for (let i = 0; i < b.length; i++) b[i] = a[i + 333] ?? 0; // b leads a by 333 samples
    expect(bestLag(a, b)).toBe(333);
  });
  it('removes the voice from the mix and keeps the rest', () => {
    const n = 44100 * 3;
    const voice = new Float32Array(n);
    const bgTrue = new Float32Array(n);
    const mix = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      voice[i] = 0.4 * Math.sin(i / 9) * (Math.sin(i / 4000) > 0 ? 1 : 0);
      bgTrue[i] = 0.05 * Math.sin(i / 97);
      mix[i] = voice[i] + bgTrue[i];
    }
    const r = backgroundOf(mix, voice);
    expect(r.bg).not.toBeNull();
    let err = 0;
    for (let i = 0; i < n; i++) err = Math.max(err, Math.abs(r.bg![i] - bgTrue[i]));
    expect(err).toBeLessThan(0.02);
  });
});

describe('guardDub end to end (real ffmpeg, stand-in provider)', () => {
  const manSrc = talk('man.mp4', 'samples/voices/tariq.v1.webp', 'samples/voices/tariq.v1.mp3');
  const womanDubWithMusic = talk('woman-dub.mp4', 'samples/voices/hamdan.v1.webp', 'samples/voices/reem.v1.mp3', 'samples/audio/music-ambient.mp3');
  const womanVoiceOnly = mp3('samples/voices/reem.v1.mp3', 'reem.mp3');
  const manVoice = mp3('samples/voices/bader.v1.mp3', 'bader.mp3');
  const manDub = talk('man-dub.mp4', 'samples/voices/tariq.v1.webp', 'samples/voices/nathan.v1.mp3');

  it('a dub that kept the man’s voice is delivered untouched', async () => {
    const bytes = new Uint8Array(readFileSync(manDub));
    const eleven = vi.fn();
    const r = await guardDub(req(dataUrl(manSrc), 'ar-gulf', true), async () => ({ bytes, mime: 'video/mp4' }), eleven, IDS);
    expect(r.meta.action).toBe('kept');
    expect(r.meta.source.gender).toBe('male');
    expect(r.file.bytes).toBe(bytes);
    expect(eleven).not.toHaveBeenCalled();
  }, 60_000);

  it('a man dubbed with a woman’s voice → Gulf man’s library voice, background kept, checked male', async () => {
    const calls: string[] = [];
    const eleven = vi.fn(async (path: string) => {
      calls.push(path.split('?')[0]);
      return audioRes(path.startsWith('/audio-isolation') ? womanVoiceOnly : manVoice);
    });
    const r = await guardDub(req(dataUrl(manSrc), 'ar-gulf', true), async () => ({ bytes: new Uint8Array(readFileSync(womanDubWithMusic)), mime: 'video/mp4' }), eleven, IDS);
    expect(r.meta.result?.gender).toBe('female');
    expect(r.meta.action).toBe('library');
    expect(['vn-hamdan', 'vn-bader']).toContain(r.meta.voice);
    expect(r.meta.final?.gender).toBe('male');
    expect(r.meta.background).toBe('kept');
    expect(calls[0]).toBe('/audio-isolation');
    expect(calls[1]).toMatch(/^\/speech-to-speech\/(H|B)$/);
    expect(r.file.mime).toBe('video/mp4');
  }, 120_000);

  it('background off → the voice is changed directly, no isolation', async () => {
    const calls: string[] = [];
    const eleven = vi.fn(async (path: string) => { calls.push(path.split('?')[0]); return audioRes(manVoice); });
    const r = await guardDub(req(dataUrl(manSrc), 'en-us', false), async () => ({ bytes: new Uint8Array(readFileSync(womanDubWithMusic)), mime: 'video/mp4' }), eleven, IDS);
    expect(r.meta.background).toBe('none');
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatch(/^\/speech-to-speech\/(M|N|T|G)$/);
    expect(r.meta.final?.gender).toBe('male');
  }, 120_000);

  it('a refused clone is dubbed again without cloning, then voiced from the library', async () => {
    const tries: boolean[] = [];
    const dubOnce = async ({ noClone }: { noClone: boolean }) => {
      tries.push(noClone);
      if (!noClone) throw new ProviderError('invalid_input', 'elevenlabs', 'dub failed: voice cloning failed, audio too short');
      return { bytes: new Uint8Array(readFileSync(womanDubWithMusic)), mime: 'video/mp4' };
    };
    const eleven = vi.fn(async (path: string) => audioRes(path.startsWith('/audio-isolation') ? womanVoiceOnly : manVoice));
    const r = await guardDub(req(dataUrl(manSrc), 'ar-gulf', true), dubOnce, eleven, IDS);
    expect(tries).toEqual([false, true]);
    expect(r.meta.cloneRefused).toBe(true);
    expect(r.meta.final?.gender).toBe('male');
  }, 120_000);

  it('if the library voice still comes out wrong, it fails (refund) instead of delivering it', async () => {
    const eleven = vi.fn(async () => audioRes(womanVoiceOnly)); // "voice change" returns a woman again
    await expect(guardDub(req(dataUrl(manSrc), 'ar-gulf', false), async () => ({ bytes: new Uint8Array(readFileSync(womanDubWithMusic)), mime: 'video/mp4' }), eleven, IDS)).rejects.toThrow(/voice check failed/);
  }, 120_000);

  it('a balance error is never retried as a clone refusal', async () => {
    const dubOnce = vi.fn(async () => { throw new ProviderError('no_balance', 'elevenlabs', 'quota_exceeded clone'); });
    await expect(guardDub(req(dataUrl(manSrc), 'ar-gulf', true), dubOnce, vi.fn(), IDS)).rejects.toThrow(/quota/);
    expect(dubOnce).toHaveBeenCalledTimes(1);
  }, 60_000);
});
