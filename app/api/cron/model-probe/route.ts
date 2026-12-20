import { ok } from '@/lib/server/http';
import { cronGuard } from '@/lib/server/cron';
import { createServiceClient } from '@/lib/supabase/admin';
import { serverSecret } from '@/lib/env';
import type { Json } from '@/lib/supabase/types';

/**
 * POST with `Authorization: Bearer <CRON_SECRET>` (sent only by the database: private.call_site_cron). Free:
 * no prediction is created. For each Replicate model queued in app_settings `probe.request` ({ models, requestedAt },
 * consumed on read), it records the model's real input schema (from the Replicate API) and the price lines shown on
 * its official page, into app_settings `probe.result.<owner/name>`. Used to wire new models exactly as the provider
 * defines them and to set prices from the official page at the time of the test.
 */
type Prop = { type?: string; enum?: unknown[]; default?: unknown; minimum?: number; maximum?: number; description?: string; format?: string; items?: unknown; allOf?: unknown[]; title?: string; 'x-order'?: number };

function slimSchema(schema: unknown) {
  const comps = (schema as { components?: { schemas?: Record<string, { properties?: Record<string, Prop>; required?: string[]; enum?: unknown[] }> } })?.components?.schemas ?? {};
  const input = comps.Input ?? {};
  const props: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input.properties ?? {})) {
    let en = v.enum;
    // enums are often referenced: allOf: [{ $ref: '#/components/schemas/aspect_ratio' }]
    const ref = (v.allOf?.[0] as { $ref?: string } | undefined)?.$ref?.split('/').pop();
    if (!en && ref && comps[ref]?.enum) en = comps[ref].enum;
    props[k] = { t: v.type ?? (ref ? 'enum' : undefined), e: en, d: v.default, min: v.minimum, max: v.maximum, f: v.format, desc: v.description?.slice(0, 160) };
  }
  return { required: input.required ?? [], props };
}

function priceLines(html: string): string[] {
  const text = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#x27;|&quot;|&amp;/g, ' ').replace(/\s+/g, ' ');
  const out = new Set<string>();
  for (const m of text.matchAll(/[^.$]{0,90}\$\d[\d.,]*[^.$]{0,90}/g)) out.add(m[0].trim().slice(0, 200));
  // prices are also embedded as JSON in the page data
  // prices are also embedded as JSON in the page data: keep the nearby fields (what the price is for)
  for (const m of html.matchAll(/"(?:price|billing|cost)[^"]{0,40}"\s*:\s*("[^"]{1,120}"|[\d.]+)/gi)) {
    const i = m.index ?? 0;
    out.add(html.slice(Math.max(0, i - 260), i + m[0].length + 140).replace(/\\u0026/g, '&').replace(/\s+/g, ' '));
  }
  return [...out].slice(0, 30);
}

export async function POST(req: Request) {
  const denied = cronGuard(req);
  if (denied) return denied;
  const sb = createServiceClient();
  const { data: rows } = await sb.from('app_settings').delete().eq('key', 'probe.request').select('value');
  const q = (rows?.[0]?.value ?? null) as unknown as { models?: string[]; fal?: string[]; requestedAt?: string } | null;
  if (!q?.models?.length && !q?.fal?.length) return ok({ ran: false, reason: 'nothing_queued' });
  if (!q.requestedAt || Date.now() - Date.parse(q.requestedAt) > 15 * 60_000) return ok({ ran: false, reason: 'expired' });
  const token = serverSecret('REPLICATE_API_TOKEN', 'replicate');
  const done: string[] = [];
  // fal: public model page only (endpoint exists? official price text) — no key, nothing is run, nothing is billed
  for (const m of (q.fal ?? []).slice(0, 8)) {
    if (!/^[a-z0-9_.-]+(\/[a-z0-9_.-]+){1,4}$/i.test(m)) continue;
    const res: Record<string, unknown> = { at: new Date().toISOString(), provider: 'fal' };
    try {
      const p = await fetch(`https://fal.ai/models/${m}`, { signal: AbortSignal.timeout(8000), cache: 'no-store', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VinomProbe/1.0)' } });
      res.pageStatus = p.status;
      if (p.ok) res.price = priceLines(await p.text()).slice(0, 12);
    } catch (e) { res.pageError = (e as Error).message.slice(0, 200); }
    // public OpenAPI of the endpoint: input fields only (names, types, enums, defaults) — no key, nothing run
    try {
      const o = await fetch(`https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=${encodeURIComponent(m)}`, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
      res.schemaStatus = o.status;
      if (o.ok) {
        const doc = (await o.json()) as { components?: { schemas?: Record<string, { properties?: Record<string, Record<string, unknown>>; required?: string[] }> } };
        const schemas = doc.components?.schemas ?? {};
        const inName = Object.keys(schemas).find((k) => /Input$/.test(k));
        const props = inName ? schemas[inName].properties ?? {} : {};
        res.input = Object.fromEntries(Object.entries(props).slice(0, 30).map(([k, v]) => [k, { type: v.type ?? (v.anyOf ? 'anyOf' : v.allOf ? 'allOf' : undefined), enum: v.enum, default: v.default, max: v.maximum, min: v.minimum, desc: typeof v.description === 'string' ? v.description.slice(0, 140) : undefined }]));
        res.required = inName ? schemas[inName].required ?? [] : [];
      }
    } catch (e) { res.schemaError = (e as Error).message.slice(0, 200); }
    await sb.from('app_settings').upsert({ key: `probe.fal.${m}`, value: res as unknown as NonNullable<Json> });
    done.push(`fal:${m}`);
  }
  for (const m of (q.models ?? []).slice(0, 6)) {
    if (!/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(m)) continue;
    const res: Record<string, unknown> = { at: new Date().toISOString() };
    try {
      const r = await fetch(`https://api.replicate.com/v1/models/${m}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000), cache: 'no-store' });
      res.apiStatus = r.status;
      if (r.ok) {
        const j = (await r.json()) as { description?: string; latest_version?: { id?: string; openapi_schema?: unknown }; run_count?: number; is_official?: boolean };
        res.description = j.description?.slice(0, 300);
        res.version = j.latest_version?.id ?? null;
        res.official = j.is_official ?? null;
        res.schema = slimSchema(j.latest_version?.openapi_schema);
      } else res.apiError = (await r.text()).slice(0, 300);
    } catch (e) { res.apiError = (e as Error).message.slice(0, 200); }
    try {
      const p = await fetch(`https://replicate.com/${m}`, { signal: AbortSignal.timeout(8000), cache: 'no-store', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VinomProbe/1.0)' } });
      res.pageStatus = p.status;
      if (p.ok) {
        const html = await p.text();
        res.price = priceLines(html);
        // the per-resolution price table, when the model has one (e.g. per second of video at each size), as plain text
        const d = html.match(/current_description\\?"\s*:\s*\\?"((?:[^"\\]|\\.)*)/);
        if (d) res.priceTable = d[1].replace(/\\u003C/gi, '<').replace(/\\u003E/gi, '>').replace(/\\[nrt"]/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 2000);
      }
    } catch (e) { res.pageError = (e as Error).message.slice(0, 200); }
    await sb.from('app_settings').upsert({ key: `probe.result.${m}`, value: res as unknown as NonNullable<Json> });
    done.push(m);
  }
  return ok({ ran: true, done });
}
