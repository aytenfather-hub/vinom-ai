import { describe, expect, it } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { holdCredits, insertGeneration, listAccepts, patchGeneration } from '@/lib/api/generation-cache';
import type { Generation } from '@/lib/types';

const gen = (over: Partial<Generation>): Generation => ({ id: 'g1', tool: 'image.create', status: 'queued', cost: 4, outputs: [], ...over } as unknown as Generation);
type L = { items: Generation[]; total: number };

describe('generation cache', () => {
  it('judges which lists a generation belongs to', () => {
    expect(listAccepts({ toolPrefix: 'image.' }, gen({}))).toBe(true);
    expect(listAccepts({ toolPrefix: 'video.' }, gen({}))).toBe(false);
    expect(listAccepts({ kind: 'image' }, gen({}))).toBe(true);
    expect(listAccepts({ kind: 'video' }, gen({ tool: 'mstudio.ad' }))).toBe(true);
    expect(listAccepts({ q: 'cat' }, gen({}))).toBeNull();
    expect(listAccepts({ status: 'succeeded' }, gen({}))).toBe(false);
  });

  it('puts a new generation on top of matching lists only, and patches it later', () => {
    const qc = new QueryClient();
    const old = gen({ id: 'g0', status: 'succeeded' });
    qc.setQueryData<L>(['generations', { toolPrefix: 'image.', limit: 2 }], { items: [old, gen({ id: 'gx', status: 'succeeded' })], total: 9 });
    qc.setQueryData<L>(['generations', { toolPrefix: 'video.' }], { items: [], total: 0 });
    insertGeneration(qc, gen({}));
    const img = qc.getQueryData<L>(['generations', { toolPrefix: 'image.', limit: 2 }])!;
    expect(img.items.map((x) => x.id)).toEqual(['g1', 'g0']);
    expect(img.total).toBe(10);
    expect(qc.getQueryData<L>(['generations', { toolPrefix: 'video.' }])!.items).toHaveLength(0);
    patchGeneration(qc, gen({ status: 'succeeded' }));
    expect(qc.getQueryData<L>(['generations', { toolPrefix: 'image.', limit: 2 }])!.items[0].status).toBe('succeeded');
  });

  it('takes the cost off the shown balance at once, never below zero', () => {
    const qc = new QueryClient();
    qc.setQueryData(['me'], { wallet: { balance: 10 } });
    holdCredits(qc, 4);
    expect((qc.getQueryData(['me']) as { wallet: { balance: number } }).wallet.balance).toBe(6);
    holdCredits(qc, 40);
    expect((qc.getQueryData(['me']) as { wallet: { balance: number } }).wallet.balance).toBe(0);
  });
});
