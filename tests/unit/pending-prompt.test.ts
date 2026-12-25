import { describe, expect, it } from 'vitest';
import { parsePending, PENDING_TTL_MS, studioHref } from '@/lib/pending-prompt';

const now = Date.parse('2026-12-25T04:00:00Z');
const raw = (o: object) => JSON.stringify(o);

describe('idea typed on the home page before signup', () => {
  it('is kept 24 hours and used as typed', () => {
    expect(parsePending(raw({ kind: 'video', prompt: 'a red fox in snow', at: now - 3600_000 }), now)).toEqual({ kind: 'video', prompt: 'a red fox in snow', at: now - 3600_000 });
    expect(parsePending(raw({ kind: 'image', prompt: 'قطة على سطح', at: now - PENDING_TTL_MS - 1 }), now)).toBeNull();
  });
  it('ignores anything broken or empty', () => {
    expect(parsePending(null, now)).toBeNull();
    expect(parsePending('{bad', now)).toBeNull();
    expect(parsePending(raw({ kind: 'audio', prompt: 'x', at: now }), now)).toBeNull();
    expect(parsePending(raw({ kind: 'image', prompt: '   ', at: now }), now)).toBeNull();
    expect(parsePending(raw({ kind: 'image', prompt: 'x', at: now + 3600_000 }), now)).toBeNull();
  });
  it('opens the matching studio with the text, marked from=home (the proxy then asks for signup, not login)', () => {
    expect(studioHref({ kind: 'video', prompt: 'a fox & a hen' })).toBe('/app/video?prompt=a%20fox%20%26%20a%20hen&from=home');
  });
});
