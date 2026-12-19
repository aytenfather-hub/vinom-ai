import { describe, expect, it } from 'vitest';
import { clipStarts, locate, move, toOutput } from '@/lib/editor/timeline';

const clips = [{ in: 1, out: 4 }, { in: 0, out: 2 }, { in: 5, out: 10 }]; // 3 s + 2 s + 5 s

describe('editor timeline', () => {
  it('lays clips one after another', () => {
    expect(clipStarts(clips)).toEqual({ starts: [0, 3, 5], total: 10 });
    expect(clipStarts([])).toEqual({ starts: [], total: 0 });
  });
  it('finds the clip and the time inside it', () => {
    expect(locate(clips, 0)).toEqual({ index: 0, local: 1 });
    expect(locate(clips, 2.5)).toEqual({ index: 0, local: 3.5 });
    expect(locate(clips, 3)).toEqual({ index: 1, local: 0 });
    expect(locate(clips, 6)).toEqual({ index: 2, local: 6 });
    expect(locate(clips, 99)).toEqual({ index: 2, local: 10 });
    expect(locate(clips, -1)).toEqual({ index: 0, local: 1 });
    expect(locate([], 1)).toEqual({ index: -1, local: 0 });
  });
  it('maps back to output time', () => {
    expect(toOutput(clips, 0, 3.5)).toBe(2.5);
    expect(toOutput(clips, 1, 1)).toBe(4);
    expect(toOutput(clips, 2, 7)).toBe(7);
    expect(toOutput(clips, 2, 99)).toBe(10);
    expect(toOutput(clips, 0, 0)).toBe(0);
    for (const t of [0, 1.2, 3, 4.9, 5, 8.7]) { const l = locate(clips, t); expect(toOutput(clips, l.index, l.local)).toBeCloseTo(t); }
  });
  it('reorders', () => {
    expect(move(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(move(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(move(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
  });
});
