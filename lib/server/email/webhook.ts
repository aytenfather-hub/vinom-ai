import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

/** How old (or how far in the future) a signed webhook may be. */
export const WEBHOOK_TOLERANCE_SEC = 5 * 60;

export class WebhookVerifyError extends Error {}

/** "v1,whsec_<base64>" (as Supabase shows it), "whsec_<base64>" or the bare base64 → key bytes. */
export function webhookKey(secret: string): Buffer {
  const b64 = secret.trim().replace(/^v1,/, '').replace(/^whsec_/, '');
  const key = Buffer.from(b64, 'base64');
  if (!key.length) throw new WebhookVerifyError('bad_secret');
  return key;
}

export function signWebhook(secret: string, id: string, timestamp: number | string, body: string): string {
  return createHmac('sha256', webhookKey(secret)).update(`${id}.${timestamp}.${body}`).digest('base64');
}

/**
 * Standard Webhooks check (what Supabase Auth Hooks send): headers webhook-id, webhook-timestamp,
 * webhook-signature ("v1,<base64>" entries separated by spaces). Throws WebhookVerifyError on any mismatch.
 * The body must be the raw request text, verified before it is parsed.
 */
export function verifyWebhook(secret: string, headers: { get(name: string): string | null }, body: string, now = Date.now()) {
  const id = headers.get('webhook-id');
  const ts = headers.get('webhook-timestamp');
  const sigHeader = headers.get('webhook-signature');
  if (!id || !ts || !sigHeader) throw new WebhookVerifyError('missing_headers');
  if (!/^\d{1,12}$/.test(ts)) throw new WebhookVerifyError('bad_timestamp');
  if (Math.abs(now / 1000 - Number(ts)) > WEBHOOK_TOLERANCE_SEC) throw new WebhookVerifyError('stale');
  const expected = Buffer.from(signWebhook(secret, id, ts, body));
  const match = sigHeader.split(' ').some((entry) => {
    const [version, sig] = entry.split(',', 2);
    if (version !== 'v1' || !sig) return false;
    const got = Buffer.from(sig);
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
  if (!match) throw new WebhookVerifyError('bad_signature');
  return { id, timestamp: Number(ts) };
}
