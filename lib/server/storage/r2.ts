import 'server-only';
import { AwsClient } from 'aws4fetch';

/**
 * Cloudflare R2 (S3-compatible) — off until its settings exist. Every value comes from the environment; nothing here
 * holds a key. Object keys are `{bucket}/{path}` inside the one R2 bucket, so the Supabase bucket names carry over.
 *
 *   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET   (server only)
 *   R2_PUBLIC_URL   public base of the bucket (custom domain or r2.dev) for public site files
 *   R2_ENDPOINT     optional override of https://{account}.r2.cloudflarestorage.com (tests use a local mock)
 */
export interface R2Config { endpoint: string; bucket: string; accessKeyId: string; secretAccessKey: string; publicUrl: string | null }

export function r2Config(env: NodeJS.ProcessEnv = process.env): R2Config | null {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL, R2_ENDPOINT } = env;
  if (!R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET || !(R2_ACCOUNT_ID || R2_ENDPOINT)) return null;
  // R2_ENDPOINT as Cloudflare shows it: with or without https://, sometimes with the bucket on the end — all accepted
  let endpoint = (R2_ENDPOINT || `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`).trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(endpoint)) endpoint = `https://${endpoint}`;
  if (endpoint.toLowerCase().endsWith(`/${R2_BUCKET.toLowerCase()}`)) endpoint = endpoint.slice(0, -(R2_BUCKET.length + 1));
  return { endpoint, bucket: R2_BUCKET, accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, publicUrl: R2_PUBLIC_URL ? R2_PUBLIC_URL.replace(/\/+$/, '') : null };
}

/** The env names R2 needs (shown by name only, e.g. on the admin readiness page). */
export const R2_ENV = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'R2_PUBLIC_URL'] as const;

const encodeKey = (key: string) => key.split('/').map(encodeURIComponent).join('/');

export class R2 {
  private aws: AwsClient;
  constructor(private cfg: R2Config) {
    this.aws = new AwsClient({ accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, service: 's3', region: 'auto' }); // used to sign only: send() makes the request and its retries
  }
  private url(key: string) { return `${this.cfg.endpoint}/${this.cfg.bucket}/${encodeKey(key)}`; }

  /**
   * Signed request to R2. aws4fetch signs; we send the bytes ourselves. Its own fetch() hands a ready-made Request to
   * the global fetch, and inside a Next.js route that fetch re-sends such a body as a chunked stream with no
   * Content-Length, which R2 refuses with 411 (seen on the live site: every generated file fell back to Supabase,
   * while the startup self-test, outside a route, passed). Retries 5xx/429 twice, quickly: a failing R2 falls back.
   */
  private async send(url: string, init: { method: string; body?: Uint8Array; headers?: Record<string, string> }): Promise<Response> {
    for (let i = 0; ; i++) {
      const signed = await this.aws.sign(url, { method: init.method, headers: init.headers, body: init.body as unknown as BodyInit });
      const res = await fetch(signed.url, { method: init.method, headers: signed.headers, body: init.body as unknown as BodyInit, cache: 'no-store' });
      if ((res.status < 500 && res.status !== 429) || i >= 2) return res;
      await res.arrayBuffer().catch(() => null);
      await new Promise((r) => setTimeout(r, 50 * 2 ** i));
    }
  }

  async put(key: string, body: Uint8Array, contentType: string, meta: Record<string, string> = {}) {
    const headers: Record<string, string> = { 'content-type': contentType };
    for (const [k, v] of Object.entries(meta)) headers[`x-amz-meta-${k}`] = v;
    const res = await this.send(this.url(key), { method: 'PUT', body, headers });
    if (!res.ok) throw new Error(`r2_put_${res.status}`);
  }

  async get(key: string): Promise<Uint8Array | null> {
    const res = await this.send(this.url(key), { method: 'GET' });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`r2_get_${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }

  /** size + our sha256 metadata, or null when the object is missing */
  async head(key: string): Promise<{ size: number; sha256: string | null; contentType: string | null } | null> {
    const res = await this.send(this.url(key), { method: 'HEAD' });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`r2_head_${res.status}`);
    return { size: Number(res.headers.get('content-length') ?? 0), sha256: res.headers.get('x-amz-meta-sha256'), contentType: res.headers.get('content-type') };
  }

  async remove(keys: string[]) {
    for (const key of keys) {
      const res = await this.send(this.url(key), { method: 'DELETE' });
      if (!res.ok && res.status !== 404) throw new Error(`r2_delete_${res.status}`);
    }
  }

  /** every key under a prefix (ListObjectsV2, paged) */
  async list(prefix: string): Promise<string[]> {
    const out: string[] = [];
    let token: string | null = null;
    do {
      const q = new URLSearchParams({ 'list-type': '2', prefix, 'max-keys': '1000' });
      if (token) q.set('continuation-token', token);
      const res = await this.send(`${this.cfg.endpoint}/${this.cfg.bucket}?${q}`, { method: 'GET' });
      if (!res.ok) throw new Error(`r2_list_${res.status}`);
      const xml = await res.text();
      for (const m of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) out.push(decodeXml(m[1]));
      token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? decodeXml(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(xml)?.[1] ?? '') || null : null;
    } while (token);
    return out;
  }

  /** a short-lived signed GET link (private files) */
  async sign(key: string, ttlSec: number): Promise<string> {
    const u = new URL(this.url(key));
    u.searchParams.set('X-Amz-Expires', String(Math.max(1, Math.min(ttlSec, 7 * 24 * 3600))));
    const req = await this.aws.sign(u.toString(), { method: 'GET', aws: { signQuery: true } });
    return req.url;
  }

  /** public link (site files only: the bucket's public domain) */
  publicUrl(key: string): string | null {
    return this.cfg.publicUrl ? `${this.cfg.publicUrl}/${encodeKey(key)}` : null;
  }
}

const decodeXml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

let client: R2 | null | undefined;
/** The R2 client, or null while R2 is not configured. */
export function r2(): R2 | null {
  if (client === undefined) { const c = r2Config(); client = c ? new R2(c) : null; }
  return client;
}
/** tests: forget the cached client after changing the environment */
export function resetR2ForTests() { client = undefined; }
