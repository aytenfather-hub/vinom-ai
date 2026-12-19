import { describe, expect, it } from 'vitest';
import { cleanCues, cueAt, groupCues, toSrt, toVtt, type SttWord } from '@/lib/subtitles/cues';
import { coverRect, frameSize } from '@/lib/subtitles/draw';

const w = (text: string, start: number, end: number, type = 'word'): SttWord => ({ text, start, end, type });

describe('subtitle cues', () => {
  it('groups words into short lines and breaks on pauses and sentence ends', () => {
    const cues = groupCues([
      w('أهلاً', 0, 0.4), w(' ', 0.4, 0.45, 'spacing'), w('وسهلاً', 0.45, 0.9), w('فيكم', 0.95, 1.3), w('اليوم.', 1.35, 1.8),
      w('(music)', 1.8, 2.5, 'audio_event'),
      w('عندنا', 3.0, 3.4), w('عرض', 3.45, 3.8), w('جديد', 3.85, 4.2),
    ]);
    expect(cues).toEqual([
      { start: 0, end: 1.8, text: 'أهلاً وسهلاً فيكم اليوم.' },
      { start: 3, end: 4.2, text: 'عندنا عرض جديد' },
    ]);
  });

  it('never makes a line longer than 42 characters or 4.5 s', () => {
    const words = Array.from({ length: 40 }, (_, i) => w('كلمة', i * 0.3, i * 0.3 + 0.25));
    for (const c of groupCues(words)) {
      expect(c.text.length).toBeLessThanOrEqual(42);
      expect(c.end - c.start).toBeLessThanOrEqual(4.5 + 1e-9);
    }
  });

  it('writes SRT and WebVTT', () => {
    const cues = [{ start: 1.5, end: 3.25, text: 'مرحبا' }, { start: 3661.001, end: 3662, text: 'Hi' }];
    expect(toSrt(cues)).toBe('1\n00:00:01,500 --> 00:00:03,250\nمرحبا\n\n2\n01:01:01,001 --> 01:01:02,000\nHi\n');
    expect(toVtt(cues).startsWith('WEBVTT\n\n00:00:01.500 --> 00:00:03.250\nمرحبا\n')).toBe(true);
  });

  it('finds the cue on screen and cleans edited cues', () => {
    const cues = cleanCues([{ start: 5, end: 4, text: 'x' }, { start: 2, end: 3, text: '  b  ' }, { start: 0, end: 1, text: 'a' }, { start: 9, end: 20, text: 'c' }], 10);
    expect(cues).toEqual([{ start: 0, end: 1, text: 'a' }, { start: 2, end: 3, text: 'b' }, { start: 9, end: 10, text: 'c' }]);
    expect(cueAt(cues, 2.5)?.text).toBe('b');
    expect(cueAt(cues, 1.5)).toBeUndefined();
  });
});

import { quote, modelBase, CREDIT_USD, toolSchemas } from '@/config/pricing';
import { getModel } from '@/lib/catalog/models';
import { routes } from '@/lib/catalog/routes';

describe('auto subtitles pricing', () => {
  const free = { planId: 'free', planMaxResolution: '720p', planBoostIncluded: false } as const;
  it('1 ✦ per started minute, ≥ 2.5× the speech-to-text cost', () => {
    expect(quote('edit.subtitles', { model: 'eleven-scribe', duration: 30 }, free as never).total).toBe(1);
    expect(quote('edit.subtitles', { model: 'eleven-scribe', duration: 61 }, free as never).total).toBe(2);
    expect(quote('edit.subtitles', { model: 'eleven-scribe', duration: 600 }, free as never).total).toBe(10);
    const p = modelBase['eleven-scribe'];
    expect(p.perUnit * CREDIT_USD).toBeGreaterThanOrEqual(p.providerUsdPerUnit * 2.5);
  });
  it('videos are limited to 10 minutes; the model is a utility on ElevenLabs (on after its real test)', () => {
    expect(toolSchemas['edit.subtitles'].safeParse({ duration: 601 }).success).toBe(false);
    const m = getModel('eleven-scribe')!;
    expect(m.utility && m.enabled).toBe(true); // real Arabic subtitles passed 2026-12-19
    expect(routes.find((r) => r.model === 'eleven-scribe')?.provider).toBe('elevenlabs');
  });
});

import { classifyHttp } from '@/lib/server/gen/types';

describe('a key missing one permission', () => {
  it('fails that job without cooling down the whole provider', () => {
    const e = classifyHttp('elevenlabs', 401, '{"detail":{"type":"authentication_error","code":"unauthorized","message":"The API key you used is missing the permission speech_to_text to execute this operation.","status":"missing_permissions"}}');
    expect(e.kind).toBe('invalid_input');
    expect(e.fallback).toBe(false);
    expect(classifyHttp('elevenlabs', 401, '{"detail":"invalid api key"}').kind).toBe('unauthorized');
  });
});

describe('frames (editor sizes)', () => {
  it('keeps the video shape for original, capped at 1920 and even', () => {
    expect(frameSize('original', 1280, 720)).toEqual({ w: 1280, h: 720 });
    expect(frameSize('original', 3840, 2160)).toEqual({ w: 1920, h: 1080 });
    expect(frameSize('original', 481, 865)).toEqual({ w: 482, h: 866 });
  });
  it('gives social sizes from the long side of the video', () => {
    expect(frameSize('9:16', 1280, 720)).toEqual({ w: 720, h: 1280 });
    expect(frameSize('1:1', 1280, 720)).toEqual({ w: 1280, h: 1280 });
    expect(frameSize('16:9', 720, 1280)).toEqual({ w: 1280, h: 720 });
  });
  it('crops at the centre like object-fit: cover', () => {
    expect(coverRect(1280, 720, 720, 1280)).toEqual({ sx: (1280 - 405) / 2, sy: 0, sw: 405, sh: 720 });
    const r = coverRect(720, 1280, 1280, 720);
    expect(r.sx).toBe(0); expect(r.sw).toBe(720); expect(r.sh).toBeCloseTo(405); expect(r.sy).toBeCloseTo((1280 - 405) / 2);
    expect(coverRect(1000, 1000, 500, 500)).toEqual({ sx: 0, sy: 0, sw: 1000, sh: 1000 });
  });
});
