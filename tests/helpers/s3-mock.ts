import http from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * A tiny local S3 (R2) stand-in for tests: PUT / GET / HEAD / DELETE objects and ListObjectsV2, path-style
 * (`/{bucket}/{key}`). Every request must be SigV4-signed (an Authorization header, or a presigned query);
 * unsigned ones get 403, as on R2. `failPuts` makes PUT answer 500 (to test the quiet fallback).
 */
export interface S3Mock { url: string; objects: Map<string, { body: Buffer; type: string; meta: Record<string, string> }>; requests: string[]; failPuts: boolean; close(): Promise<void> }

export async function startS3Mock(bucket: string, accessKeyId: string): Promise<S3Mock> {
  const objects: S3Mock['objects'] = new Map();
  const requests: string[] = [];
  const state = { failPuts: false };
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url ?? '/', 'http://x');
    requests.push(`${req.method} ${u.pathname}`);
    const auth = req.headers.authorization ?? '';
    const signed = auth.startsWith(`AWS4-HMAC-SHA256 Credential=${accessKeyId}/`) && auth.includes('/auto/s3/aws4_request')
      || (u.searchParams.get('X-Amz-Algorithm') === 'AWS4-HMAC-SHA256' && (u.searchParams.get('X-Amz-Credential') ?? '').startsWith(`${accessKeyId}/`) && !!u.searchParams.get('X-Amz-Signature'));
    if (!signed) { res.writeHead(403).end('<Error><Code>AccessDenied</Code></Error>'); return; }
    const [, b, ...rest] = u.pathname.split('/');
    if (b !== bucket) { res.writeHead(404).end('<Error><Code>NoSuchBucket</Code></Error>'); return; }
    const key = rest.map(decodeURIComponent).join('/');
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    if (req.method === 'GET' && !key && u.searchParams.get('list-type') === '2') {
      const prefix = u.searchParams.get('prefix') ?? '';
      const keys = [...objects.keys()].filter((k) => k.startsWith(prefix)).sort();
      const max = Number(u.searchParams.get('max-keys') ?? 1000);
      const start = Number(u.searchParams.get('continuation-token') ?? 0);
      const page = keys.slice(start, start + max);
      const more = start + max < keys.length;
      const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      res.writeHead(200, { 'content-type': 'application/xml' }).end(`<ListBucketResult>${page.map((k) => `<Contents><Key>${esc(k)}</Key></Contents>`).join('')}<IsTruncated>${more}</IsTruncated>${more ? `<NextContinuationToken>${start + max}</NextContinuationToken>` : ''}</ListBucketResult>`);
      return;
    }
    if (req.method === 'PUT') {
      if (state.failPuts) { res.writeHead(500).end(); return; }
      const meta: Record<string, string> = {};
      for (const [h, v] of Object.entries(req.headers)) if (h.startsWith('x-amz-meta-')) meta[h.slice(11)] = String(v);
      objects.set(key, { body: Buffer.concat(chunks), type: String(req.headers['content-type'] ?? 'application/octet-stream'), meta });
      res.writeHead(200).end();
      return;
    }
    const o = objects.get(key);
    if (req.method === 'DELETE') { objects.delete(key); res.writeHead(204).end(); return; }
    if (!o) { res.writeHead(404).end(); return; }
    const headers: Record<string, string> = { 'content-type': o.type, 'content-length': String(o.body.length) };
    for (const [k, v] of Object.entries(o.meta)) headers[`x-amz-meta-${k}`] = v;
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : o.body);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`, objects, requests,
    get failPuts() { return state.failPuts; }, set failPuts(v: boolean) { state.failPuts = v; },
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
}
