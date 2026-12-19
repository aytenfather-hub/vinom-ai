import { describe, expect, it } from 'vitest';
import { DUB_MAX_SEC, dubLangCode, dubProblem } from '@/lib/catalog/dub';
import { estimateElevenCredits } from '@/lib/server/gen/quota-math';

describe('dubbing', () => {
  it('maps studio languages to provider codes (Arabic dialects → ar)', () => {
    expect(dubLangCode('ar-gulf')).toBe('ar');
    expect(dubLangCode('en-gb')).toBe('en');
    expect(dubLangCode('auto')).toBeNull();
    expect(dubLangCode('auto', true)).toBe('auto');
    expect(dubLangCode('xx')).toBeNull();
  });
  it('checks length, size and languages before any charge', () => {
    expect(dubProblem({ sec: 30, bytes: 5e6 }, 'auto', 'ar-gulf')).toBeNull();
    expect(dubProblem({ sec: 30, bytes: 5e6 }, 'en-us', 'en-gb')).toMatch(/different/);
    expect(dubProblem({ sec: DUB_MAX_SEC + 1, bytes: 5e6 }, 'en-us', 'ar-msa')).toMatch(/2 minutes/);
    expect(dubProblem({ sec: 0, bytes: 5e6 }, 'en-us', 'ar-msa')).toMatch(/length/);
    expect(dubProblem({ sec: 30, bytes: 200e6 }, 'en-us', 'ar-msa')).toMatch(/100 MB/);
  });
  it('reserves ElevenLabs credits per second of video', () => {
    expect(estimateElevenCredits('audio.dub', 'eleven-dub', { duration: 10 }, '')).toBe(500);
  });
});
