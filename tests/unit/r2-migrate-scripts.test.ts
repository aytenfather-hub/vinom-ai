import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startS3Mock, type S3Mock } from '../helpers/s3-mock';
// @ts-expect-error plain ESM script without types
import { copyBucket, r2Storage, sha256, summarize, supabaseStorage, publicVerifier } from '../../scripts/r2/lib.mjs';
// @ts-expect-error plain ESM script without types
import { switchSql } from '../../scripts/r2-migrate-user-files.mjs';

/** Supabase Storage API stand-in: list (one folder level, folders have id null) + authenticated download. */
const files = new Map<string, Buffer>(); // `${bucket}/${path}`
const KEY = 'service-key-test';
let sbServer: http.Server, sbUrl = '';
beforeAll(async () => {
  sbServer = http.createServer(async (req, res) => {
    if (req.headers.authorization !== `Bearer ${KEY}`) { res.writeHead(401).end(); return; }
    const u = new URL(req.url ?? '/', 'http://x');
    const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
    const list = /^\/storage\/v1\/object\/list\/([^/]+)$/.exec(u.pathname);
    if (list && req.method === 'POST') {
      const { prefix, limit, offset } = JSON.parse(Buffer.concat(chunks).toString());
      const base = `${list[1]}/${prefix ? `${prefix}/` : ''}`;
      const names = new Map<string, Buffer | null>();
      for (const [k, v] of files) if (k.startsWith(base)) { const rest = k.slice(base.length); const [head, ...more] = rest.split('/'); names.set(head, more.length ? null : v); }
      const items = [...names].sort().slice(offset, offset + limit).map(([name, v]) => (v ? { name, id: `id-${name}`, metadata: { size: v.length, mimetype: 'image/png' } } : { name, id: null, metadata: null }));
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(items));
      return;
    }
    const get = /^\/storage\/v1\/object\/([^/]+)\/(.+)$/.exec(u.pathname);
    const body = get ? files.get(`${get[1]}/${get[2].split('/').map(decodeURIComponent).join('/')}`) : undefined;
    if (!body) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': 'image/png' }).end(body);
  });
  await new Promise<void>((r) => sbServer.listen(0, '127.0.0.1', r));
  sbUrl = `http://127.0.0.1:${(sbServer.address() as AddressInfo).port}`;
  s3 = await startS3Mock('vinom', 'AKIATEST');
});
afterAll(async () => { await new Promise((r) => sbServer.close(r)); await s3.close(); });
let s3: S3Mock;
beforeEach(() => { files.clear(); s3.objects.clear(); s3.failPuts = false; });

const sb = () => supabaseStorage({ url: sbUrl, key: KEY });
const r2 = () => r2Storage({ endpoint: s3.url, bucket: 'vinom', accessKeyId: 'AKIATEST', secretAccessKey: 'x' });

describe('R2 copy scripts', () => {
  beforeEach(() => {
    files.set('site-media/v2/a.png', Buffer.from('aaaa'));
    files.set('site-media/v2/deep/b c.png', Buffer.from('bbbbbb'));
    files.set('site-media/top.png', Buffer.from('t'));
  });

  it('dry run lists every file (nested folders too) and writes nothing', async () => {
    const rows = await copyBucket({ sb: sb(), r2: r2(), bucket: 'site-media', apply: false });
    expect(rows.map((r: { path: string }) => r.path).sort()).toEqual(['top.png', 'v2/a.png', 'v2/deep/b c.png']);
    expect(rows.every((r: { status: string }) => r.status === 'would-copy')).toBe(true);
    expect(s3.objects.size).toBe(0);
    expect(s3.requests.some((q) => q.startsWith('PUT'))).toBe(false);
  });

  it('apply copies each file, verifies size + sha256, and never touches Supabase', async () => {
    const before = new Map(files);
    const rows = await copyBucket({ sb: sb(), r2: r2(), bucket: 'site-media', apply: true });
    expect(summarize(rows)).toMatchObject({ files: 3, ok: true, byStatus: { copied: 3 } });
    expect(s3.objects.get('site-media/v2/deep/b c.png')!.body.toString()).toBe('bbbbbb');
    expect(s3.objects.get('site-media/v2/a.png')!.meta.sha256).toBe(sha256(Buffer.from('aaaa')));
    expect(files).toEqual(before); // originals untouched
  });

  it('running again skips files already verified in R2', async () => {
    await copyBucket({ sb: sb(), r2: r2(), bucket: 'site-media', apply: true });
    const rows = await copyBucket({ sb: sb(), r2: r2(), bucket: 'site-media', apply: true });
    expect(summarize(rows).byStatus).toEqual({ 'skipped-same': 3 });
    const dry = await copyBucket({ sb: sb(), r2: r2(), bucket: 'site-media', apply: false });
    expect(summarize(dry).byStatus).toEqual({ 'already-there': 3 });
  });

  it('a corrupted copy in R2 is detected (mismatch) and the run is not ok', async () => {
    const real = r2();
    const lying = { ...real, head: async (k: string) => { const h = await real.head(k); return h ? { ...h, sha256: 'bad' } : h; } };
    const rows = await copyBucket({ sb: sb(), r2: lying, bucket: 'site-media', apply: true });
    expect(summarize(rows).ok).toBe(false);
    expect(rows.every((r: { status: string }) => r.status === 'mismatch')).toBe(true);
  });

  it('an R2 failure is reported per file, not thrown', async () => {
    s3.failPuts = true;
    const rows = await copyBucket({ sb: sb(), r2: r2Storage({ endpoint: s3.url, bucket: 'vinom', accessKeyId: 'AKIATEST', secretAccessKey: 'x' }), bucket: 'site-media', prefix: 'v2/deep', apply: true });
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('error');
  }, 20_000);

  it('the public check compares the bytes served by the public URL', async () => {
    const pub = http.createServer((req, res) => { const k = decodeURIComponent((req.url ?? '').slice(1)); const o = s3.objects.get(k); if (!o) { res.writeHead(404).end(); return; } res.end(k.endsWith('top.png') ? Buffer.from('tampered') : o.body); });
    await new Promise<void>((r) => pub.listen(0, '127.0.0.1', r));
    const pubUrl = `http://127.0.0.1:${(pub.address() as AddressInfo).port}`;
    const rows = await copyBucket({ sb: sb(), r2: r2(), bucket: 'site-media', apply: true, verifyPublic: publicVerifier(pubUrl) });
    await new Promise((r) => pub.close(r));
    const by = Object.fromEntries(rows.map((r: { path: string; status: string }) => [r.path, r.status]));
    expect(by).toEqual({ 'top.png': 'public-mismatch', 'v2/a.png': 'copied', 'v2/deep/b c.png': 'copied' });
  });

  it('user-files switch SQL covers only verified files and has an exact rollback', () => {
    const s = switchSql([
      { bucket: 'generations', path: 'u1/g1/0.png', status: 'copied' },
      { bucket: 'uploads', path: "u1/it's.jpg", status: 'skipped-same' },
      { bucket: 'generations', path: 'u1/bad.png', status: 'mismatch' },
      { bucket: 'avatars', path: 'u1/a.png', status: 'error' },
    ]);
    expect(s.count).toBe(2);
    expect(s.switchSql).toContain("('generations', 'u1/g1/0.png')");
    expect(s.switchSql).toContain("('uploads', 'u1/it''s.jpg')");
    expect(s.switchSql).not.toContain('bad.png');
    expect(s.switchSql).not.toContain("'u1/a.png'");
    expect(s.switchSql).not.toMatch(/\bdelete\b/i);
    expect(s.rollbackSql).toContain('substr(');
    expect(switchSql([]).count).toBe(0);
  });
});
