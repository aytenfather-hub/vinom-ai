import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { startS3Mock, type S3Mock } from '../helpers/s3-mock';

/** Supabase Storage stand-in: one Map per bucket. */
const sbFiles = new Map<string, Map<string, Uint8Array>>();
const bucketOf = (b: string) => { if (!sbFiles.has(b)) sbFiles.set(b, new Map()); return sbFiles.get(b)!; };
vi.mock('@/lib/supabase/admin', () => ({
  createServiceClient: () => ({
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string, bytes: Uint8Array) => { bucketOf(bucket).set(path, bytes); return { error: null }; },
        download: async (path: string) => { const b = bucketOf(bucket).get(path); return { data: b ? new Blob([b as BlobPart]) : null, error: b ? null : { message: 'not found' } }; },
        createSignedUrls: async (paths: string[]) => ({ data: paths.filter((p) => bucketOf(bucket).has(p)).map((p) => ({ path: p, signedUrl: `https://sb.test/storage/v1/object/sign/${bucket}/${p}?token=t` })) }),
        remove: async (paths: string[]) => { for (const p of paths) bucketOf(bucket).delete(p); return { error: null }; },
      }),
    },
  }),
}));

const KEY = 'AKIATEST';
let s3: S3Mock;
const R2_ENV = { R2_ACCOUNT_ID: 'acct', R2_ACCESS_KEY_ID: KEY, R2_SECRET_ACCESS_KEY: 'secret-test', R2_BUCKET: 'vinom', R2_PUBLIC_URL: 'https://media.test' };
function setEnv(vars: Record<string, string | undefined>) { for (const [k, v] of Object.entries(vars)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
const clearR2 = () => setEnv({ STORAGE_DRIVER: undefined, R2_ACCOUNT_ID: undefined, R2_ACCESS_KEY_ID: undefined, R2_SECRET_ACCESS_KEY: undefined, R2_BUCKET: undefined, R2_PUBLIC_URL: undefined, R2_ENDPOINT: undefined });

async function load() {
  const r2 = await import('@/lib/server/storage/r2');
  r2.resetR2ForTests();
  return import('@/lib/server/storage');
}
const bytes = (s: string) => new Uint8Array(Buffer.from(s));

beforeAll(async () => { s3 = await startS3Mock('vinom', KEY); });
afterAll(async () => { clearR2(); await s3.close(); });
beforeEach(() => { sbFiles.clear(); s3.objects.clear(); s3.failPuts = false; clearR2(); });

describe('storage driver: supabase (default)', () => {
  it('stores, reads, signs and deletes in Supabase with a plain path', async () => {
    const st = await load();
    expect(st.writeDriver()).toBe('supabase');
    const p = await st.putObject('generations', 'u1/g1/0.png', bytes('png!'), 'image/png');
    expect(p).toBe('u1/g1/0.png');
    expect(Buffer.from((await st.getObject('generations', p))!).toString()).toBe('png!');
    expect(await st.signObject('generations', p)).toContain('/storage/v1/object/sign/generations/u1/g1/0.png');
    await st.removeObjects('generations', [p]);
    expect(bucketOf('generations').has(p)).toBe(false);
    expect(s3.requests.length).toBe(0); // R2 never touched
  });

  it('STORAGE_DRIVER=r2 without the R2 settings stays on Supabase (switches itself off quietly)', async () => {
    setEnv({ STORAGE_DRIVER: 'r2', R2_BUCKET: 'vinom' });
    const st = await load();
    expect(st.writeDriver()).toBe('supabase');
    expect(await st.putObject('uploads', 'u1/a.jpg', bytes('x'), 'image/jpeg')).toBe('u1/a.jpg');
  });

  it('R2 settings present but STORAGE_DRIVER unset: still Supabase', async () => {
    setEnv({ ...R2_ENV, R2_ENDPOINT: s3.url });
    const st = await load();
    expect(st.writeDriver()).toBe('supabase');
  });
});

describe('storage driver: r2 (local S3 mock)', () => {
  beforeEach(() => setEnv({ ...R2_ENV, R2_ENDPOINT: s3.url, STORAGE_DRIVER: 'r2' }));

  it('new files go to R2 under {bucket}/{path}, recorded with the r2: prefix and a sha256 tag', async () => {
    const st = await load();
    expect(st.writeDriver()).toBe('r2');
    const p = await st.putObject('generations', 'u1/g1/0.mp4', bytes('video'), 'video/mp4');
    expect(p).toBe('r2:u1/g1/0.mp4');
    const o = s3.objects.get('generations/u1/g1/0.mp4')!;
    expect(o.type).toBe('video/mp4');
    expect(o.meta.sha256).toBe(st.sha256Hex(bytes('video')));
    expect(bucketOf('generations').size).toBe(0);
    expect(Buffer.from((await st.getObject('generations', p))!).toString()).toBe('video');
    expect(st.plainPath(p)).toBe('u1/g1/0.mp4');
  });

  it('signs R2 and Supabase paths in one call; the R2 link is a working presigned GET', async () => {
    const st = await load();
    bucketOf('generations').set('u1/old.png', bytes('old'));
    const p = await st.putObject('generations', 'u1/new.png', bytes('new'), 'image/png');
    const links = await st.signObjects('generations', ['u1/old.png', p], 600);
    expect(links.get('u1/old.png')).toContain('sb.test');
    const r2Link = links.get(p)!;
    expect(r2Link).toContain('X-Amz-Signature=');
    expect(r2Link).toContain('X-Amz-Expires=600');
    const res = await fetch(r2Link);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('new');
    // an unsigned request is refused
    expect((await fetch(`${s3.url}/vinom/generations/u1/new.png`)).status).toBe(403);
  });

  it('old Supabase files keep working while new ones go to R2', async () => {
    const st = await load();
    bucketOf('uploads').set('u1/legacy.jpg', bytes('legacy'));
    expect(Buffer.from((await st.getObject('uploads', 'u1/legacy.jpg'))!).toString()).toBe('legacy');
  });

  it('deletes each file where it lives; lists a user\'s R2 files for account erasure', async () => {
    const st = await load();
    bucketOf('uploads').set('u1/legacy.jpg', bytes('legacy'));
    const a = await st.putObject('uploads', 'u1/a.jpg', bytes('a'), 'image/jpeg');
    await st.putObject('uploads', 'u1/sub/b.jpg', bytes('b'), 'image/jpeg');
    await st.putObject('uploads', 'u2/c.jpg', bytes('c'), 'image/jpeg');
    expect((await st.listR2UserObjects('uploads', 'u1')).sort()).toEqual(['r2:u1/a.jpg', 'r2:u1/sub/b.jpg']);
    await st.removeObjects('uploads', ['u1/legacy.jpg', a]);
    expect(bucketOf('uploads').has('u1/legacy.jpg')).toBe(false);
    expect(s3.objects.has('uploads/u1/a.jpg')).toBe(false);
    expect(s3.objects.has('uploads/u2/c.jpg')).toBe(true);
  });

  it('an R2 write failure falls back to Supabase (the user never sees it)', async () => {
    const st = await load();
    s3.failPuts = true;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const p = await st.putObject('generations', 'u1/g2/0.png', bytes('x'), 'image/png');
    expect(p).toBe('u1/g2/0.png');
    expect(bucketOf('generations').has('u1/g2/0.png')).toBe(true);
    warn.mockRestore();
  });

  it('a missing R2 object reads as null', async () => {
    const st = await load();
    expect(await st.getObject('generations', 'r2:u1/nope.png')).toBeNull();
  });

  it('lists across pages (more than one ListObjectsV2 page)', async () => {
    const { R2, r2Config } = await import('@/lib/server/storage/r2');
    const client = new R2(r2Config()!);
    for (let i = 0; i < 5; i++) s3.objects.set(`generations/u9/${i}.png`, { body: Buffer.from('x'), type: 'image/png', meta: {} });
    const orig = URLSearchParams.prototype.set;
    // force small pages through the real code path
    URLSearchParams.prototype.set = function (k: string, v: string) { return orig.call(this, k, k === 'max-keys' ? '2' : v); };
    try { expect((await client.list('generations/u9/')).length).toBe(5); } finally { URLSearchParams.prototype.set = orig; }
  });
});

describe('r2 config', () => {
  it('needs key id, secret, bucket and an account (or endpoint); the public URL is optional', async () => {
    const { r2Config } = await import('@/lib/server/storage/r2');
    expect(r2Config({} as unknown as NodeJS.ProcessEnv)).toBeNull();
    expect(r2Config({ R2_ACCESS_KEY_ID: 'a', R2_SECRET_ACCESS_KEY: 'b', R2_BUCKET: 'c' } as unknown as NodeJS.ProcessEnv)).toBeNull();
    const c = r2Config({ R2_ACCOUNT_ID: 'acc', R2_ACCESS_KEY_ID: 'a', R2_SECRET_ACCESS_KEY: 'b', R2_BUCKET: 'c' } as unknown as NodeJS.ProcessEnv)!;
    expect(c.endpoint).toBe('https://acc.r2.cloudflarestorage.com');
    expect(c.publicUrl).toBeNull();
  });
});

describe('r2 self-test (connection check)', () => {
  it('write → read → delete → gone, and leaves nothing behind', async () => {
    const { r2SelfTest, formatSelfTest } = await import('@/lib/server/storage/selftest');
    const r = await r2SelfTest({ ...R2_ENV, R2_ENDPOINT: s3.url } as unknown as NodeJS.ProcessEnv);
    expect(r.ok).toBe(true);
    expect(r.steps.map((s) => s.step)).toEqual(['put', 'get', 'delete', 'gone']);
    expect(s3.objects.size).toBe(0);
    const line = formatSelfTest(r);
    expect(line).toMatch(/^\[r2-selftest\] OK put=ok/);
    expect(line).not.toContain('secret-test');
    expect(line).not.toContain(KEY);
  });

  it('reports the failing step with its status code (no secrets)', async () => {
    const { r2SelfTest, formatSelfTest } = await import('@/lib/server/storage/selftest');
    s3.failPuts = true;
    const r = await r2SelfTest({ ...R2_ENV, R2_ENDPOINT: s3.url } as unknown as NodeJS.ProcessEnv);
    expect(r.ok).toBe(false);
    expect(r.steps[0]).toMatchObject({ step: 'put', ok: false, detail: 'r2_put_500' });
    expect(formatSelfTest(r)).not.toContain('secret-test');
  });

  it('not configured → skipped', async () => {
    const { r2SelfTest } = await import('@/lib/server/storage/selftest');
    expect((await r2SelfTest({} as unknown as NodeJS.ProcessEnv)).configured).toBe(false);
  });

  it('accepts R2_ENDPOINT without https:// or with the bucket on the end', async () => {
    const { r2Config } = await import('@/lib/server/storage/r2');
    const base = { R2_ACCESS_KEY_ID: 'a', R2_SECRET_ACCESS_KEY: 'b', R2_BUCKET: 'vinom-media' };
    expect(r2Config({ ...base, R2_ENDPOINT: 'abc.r2.cloudflarestorage.com' } as unknown as NodeJS.ProcessEnv)!.endpoint).toBe('https://abc.r2.cloudflarestorage.com');
    expect(r2Config({ ...base, R2_ENDPOINT: 'https://abc.r2.cloudflarestorage.com/vinom-media/' } as unknown as NodeJS.ProcessEnv)!.endpoint).toBe('https://abc.r2.cloudflarestorage.com');
  });
});
