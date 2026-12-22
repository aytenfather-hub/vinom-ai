import { describe, expect, it } from 'vitest';
import { pickPaths } from '@/components/providers/scoped-messages';

describe('pickPaths (messages sent to the browser)', () => {
  const all = { a: { b: { c: 'x', d: 'y' }, e: 'z' }, f: { g: 'w' } };
  it('copies only the listed paths and keeps the original subtree objects', () => {
    const out = pickPaths(all, ['a.b', 'f']);
    expect(out).toEqual({ a: { b: { c: 'x', d: 'y' } }, f: { g: 'w' } });
    expect((out.a as { b: unknown }).b).toBe(all.a.b);
  });
  it('a shorter path wins and the source is never written to', () => {
    const before = JSON.stringify(all);
    const out = pickPaths(all, ['a.b.c', 'a', 'a.e']);
    expect(out.a).toBe(all.a);
    expect(JSON.stringify(all)).toBe(before);
  });
  it('skips paths that do not exist', () => {
    expect(pickPaths(all, ['nope.x'])).toEqual({});
  });
});
