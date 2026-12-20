import { describe, expect, it } from 'vitest';
import { parseInputRef } from '@/lib/server/gen/input-ref';

const opts = { supabaseUrl: 'https://proj.supabase.co', userId: 'user-1', buckets: ['uploads', 'generations'] };
const signed = (bucket: string, path: string, host = 'proj.supabase.co') => `https://${host}/storage/v1/object/sign/${bucket}/${path}?token=abc.def`;

describe('parseInputRef', () => {
  it('accepts library references', () => {
    expect(parseInputRef('asset:e233344b-566a-4e48-8c24-071a32d2df84', opts)).toEqual({ by: 'id', id: 'e233344b-566a-4e48-8c24-071a32d2df84' });
    expect(parseInputRef('asset:', opts)).toBeNull();
    expect(parseInputRef("asset:x' or 1=1", opts)).toBeNull();
  });
  it('accepts our own signed link to a file in the caller folder', () => {
    expect(parseInputRef(signed('uploads', 'user-1/2f5c.jpg'), opts)).toEqual({ by: 'path', bucket: 'uploads', path: 'user-1/2f5c.jpg' });
    expect(parseInputRef(signed('generations', 'user-1/gen/0.mp4'), opts)).toEqual({ by: 'path', bucket: 'generations', path: 'user-1/gen/0.mp4' });
  });
  it("refuses someone else's file, other hosts, other buckets and odd paths", () => {
    expect(parseInputRef(signed('uploads', 'user-2/a.jpg'), opts)).toBeNull();
    expect(parseInputRef(signed('uploads', 'user-1/a.jpg', 'evil.example.com'), opts)).toBeNull();
    expect(parseInputRef(signed('avatars', 'user-1/a.jpg'), opts)).toBeNull();
    expect(parseInputRef(signed('uploads', 'user-1/../user-2/a.jpg'), opts)).toBeNull();
    expect(parseInputRef(signed('uploads', 'user-1%2F..%2Fuser-2/a.jpg'), opts)).toBeNull();
    expect(parseInputRef(signed('uploads', 'user-1/a.jpg').replace('https:', 'http:'), opts)).toBeNull();
    expect(parseInputRef('https://proj.supabase.co/storage/v1/object/public/uploads/user-1/a.jpg', opts)).toBeNull();
    expect(parseInputRef('https://example.com/cat.jpg', opts)).toBeNull();
    expect(parseInputRef('data:image/png;base64,AAAA', opts)).toBeNull();
    expect(parseInputRef(signed('uploads', 'user-1/a.jpg'), { ...opts, supabaseUrl: undefined })).toBeNull();
  });
});

import { createGenerationBody } from '@/lib/server/jobs';
describe('API inputs accept url, ref or a plain string', () => {
  it('normalizes the three shapes', () => {
    const base = { tool: 'image.create', prompt: 'x', params: {} };
    for (const inputs of [[{ kind: 'image', url: 'asset:abc' }], [{ kind: 'image', ref: 'asset:abc' }], ['asset:abc']]) {
      const r = createGenerationBody.safeParse({ ...base, inputs });
      expect(r.success).toBe(true);
      expect(r.data?.inputs?.[0]).toMatchObject({ url: 'asset:abc', kind: 'image' });
    }
    const bad = createGenerationBody.safeParse({ ...base, inputs: [{ kind: 'image' }] });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.path.join('.')).toBe('inputs.0.url');
  });
});
