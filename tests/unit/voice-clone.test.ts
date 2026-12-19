import { describe, expect, it } from 'vitest';
import { cloneSampleProblem } from '@/lib/catalog/clone';
import { estimateElevenCredits } from '@/lib/server/gen/quota-math';

describe('voice clone limits', () => {
  it('accepts a normal voice sample', () => {
    expect(cloneSampleProblem({ bytes: 800_000, mime: 'audio/mpeg' })).toBeNull();
    expect(cloneSampleProblem({ bytes: 2_000_000, mime: 'audio/wav' })).toBeNull();
  });
  it('refuses video, empty and oversized files before any charge', () => {
    expect(cloneSampleProblem({ bytes: 800_000, mime: 'video/mp4' })).toMatch(/MP3/);
    expect(cloneSampleProblem({ bytes: 0, mime: 'audio/mpeg' })).toMatch(/read/);
    expect(cloneSampleProblem({ bytes: 11 * 1024 * 1024, mime: 'audio/mpeg' })).toMatch(/10 MB/);
  });
  it('reserves ElevenLabs credits for the spoken text like TTS', () => {
    expect(estimateElevenCredits('audio.clone', 'eleven-flash-v2-5', {}, 'x'.repeat(100))).toBe(50);
  });
});
