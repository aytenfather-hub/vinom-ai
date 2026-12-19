import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ createServiceClient: () => ({}) }));
import { decodeDataUri, download } from '@/lib/server/gen/storage';

describe('provider data URI outputs', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64');
  it('decodes an image data URI for an image job', () => {
    expect(decodeDataUri(`data:image/png;base64,${png}`, 'image')?.[1]).toBe(0x50);
  });
  it('refuses a data URI of another kind', async () => {
    expect(decodeDataUri(`data:text/html;base64,${png}`, 'image')).toBeNull();
    await expect(download(`data:video/mp4;base64,${png}`, 'image')).rejects.toThrow('output_data_uri_rejected');
  });
  it('names the refused host', async () => {
    await expect(download('https://evil.example/x.png', 'image')).rejects.toThrow('output_host_not_allowed:evil.example');
  });
});
