import 'server-only';

/**
 * Cloudflare Turnstile check for the sign-up form.
 * Off (always passes) until TURNSTILE_SECRET_KEY is set in the server env, so the site works before the owner
 * creates the widget. Once on: a missing or rejected token fails. If Cloudflare itself cannot be reached, the
 * sign-up is let through (logged) — the per-network and per-device sign-up limits still apply.
 */
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export const turnstileOn = () => Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());

export async function verifyTurnstile(token: string | undefined, ip: string | undefined, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return true;
  if (!token || token.length > 2048) return false;
  const form = new URLSearchParams({ secret, response: token });
  if (ip && ip !== 'unknown') form.set('remoteip', ip);
  try {
    const res = await fetchImpl(VERIFY_URL, { method: 'POST', body: form, signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`siteverify ${res.status}`);
    const out = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (!out.success) console.warn('[turnstile] rejected', (out['error-codes'] ?? []).join(','));
    return out.success === true;
  } catch (e) {
    console.error('[turnstile] unreachable, letting the sign-up through', e instanceof Error ? e.message : e);
    return true;
  }
}
