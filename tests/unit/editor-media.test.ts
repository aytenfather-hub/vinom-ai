import { describe, expect, it } from 'vitest';
import { allowedMediaUrl, editorMediaUrl, mediaHostsFrom } from '@/lib/editor/media-hosts';

const hosts = mediaHostsFrom({ R2_ACCOUNT_ID: 'abc123', R2_PUBLIC_URL: 'https://media.example.com', NEXT_PUBLIC_SUPABASE_URL: 'https://proj.supabase.co' });
const signed = 'https://abc123.r2.cloudflarestorage.com/vinom/u/1.mp4?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=deadbeef';

describe('editor media route: which links it may fetch', () => {
  it('accepts our signed R2 links, our public R2 address and our Supabase storage links', () => {
    expect(allowedMediaUrl(signed, hosts)?.host).toBe('abc123.r2.cloudflarestorage.com');
    expect(allowedMediaUrl('https://media.example.com/a/b.mp4', hosts)).not.toBeNull();
    expect(allowedMediaUrl('https://proj.supabase.co/storage/v1/object/sign/media/a.mp4?token=x', hosts)).not.toBeNull();
    expect(allowedMediaUrl('https://proj.supabase.co/storage/v1/object/public/site-media/a.mp4', hosts)).not.toBeNull();
  });
  it('refuses unsigned R2 links, other accounts, other hosts, http, ports and credentials', () => {
    expect(allowedMediaUrl('https://abc123.r2.cloudflarestorage.com/vinom/u/1.mp4', hosts)).toBeNull();
    expect(allowedMediaUrl(signed.replace('abc123', 'other99'), hosts)).toBeNull();
    expect(allowedMediaUrl('https://evil.example/x.mp4?X-Amz-Signature=1', hosts)).toBeNull();
    expect(allowedMediaUrl(signed.replace('https:', 'http:'), hosts)).toBeNull();
    expect(allowedMediaUrl(signed.replace('.com/', '.com:8443/'), hosts)).toBeNull();
    expect(allowedMediaUrl(signed.replace('https://', 'https://a:b@'), hosts)).toBeNull();
    expect(allowedMediaUrl('https://proj.supabase.co/rest/v1/profiles', hosts)).toBeNull();
    expect(allowedMediaUrl('http://169.254.169.254/latest/meta-data', hosts)).toBeNull();
    expect(allowedMediaUrl('not a url', hosts)).toBeNull();
  });
  it('reads R2_ENDPOINT written with or without https:// and a bucket on the end', () => {
    const h = mediaHostsFrom({ R2_ENDPOINT: 'xyz.r2.cloudflarestorage.com/vinom' });
    expect(h.r2).toEqual(['xyz.r2.cloudflarestorage.com']);
  });
  it('the editor rewrites only cross-site storage links, and only with the switch on', () => {
    expect(editorMediaUrl(signed, true, 'https://vinomai.com')).toBe(`/api/editor/media?u=${encodeURIComponent(signed)}`);
    expect(editorMediaUrl(signed, false, 'https://vinomai.com')).toBe(signed);
    expect(editorMediaUrl('/media/local.mp4', true, 'https://vinomai.com')).toBe('/media/local.mp4');
    expect(editorMediaUrl('blob:https://vinomai.com/1', true, 'https://vinomai.com')).toBe('blob:https://vinomai.com/1');
    expect(editorMediaUrl('data:video/mp4;base64,AA', true, 'https://vinomai.com')).toBe('data:video/mp4;base64,AA');
    expect(editorMediaUrl('https://youtube.com/x', true, 'https://vinomai.com')).toBe('https://youtube.com/x');
    expect(editorMediaUrl(undefined, true, 'https://vinomai.com')).toBe('');
  });
});
