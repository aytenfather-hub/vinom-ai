import { z } from 'zod';
import { fail, latency, ok, readJson } from '@/lib/server/http';
import { setSession } from '@/lib/server/session';
import { DEMO_USERS } from '@/lib/server/seed';
import { isRealData } from '@/lib/env';
import { createUserClient } from '@/lib/supabase/server';
import { oauthProviders } from '@/lib/server/auth/providers';
import { authCallbackUrl, safePath } from '@/lib/server/auth/links';
import { encodeAttribution, sanitizeAttribution } from '@/lib/attribution';

const body = z.object({ provider: z.enum(['google', 'apple']), next: z.string().max(500).nullish(), src: z.unknown().optional() });

/** GET: which providers are switched on (for the buttons). */
export async function GET() {
  return ok(await oauthProviders());
}

/**
 * Start "Continue with Google / Apple".
 * - Real mode: returns the provider's sign-in URL. The PKCE verifier cookie is set on this response,
 *   and the provider sends the user back through /api/auth/callback, which creates the session.
 *   A provider that is not switched on answers "coming soon" (Apple stays locked behind `auth.apple`).
 * - Demo: signs in as the Pro demo user.
 */
export async function POST(req: Request) {
  const parsed = body.safeParse(await readJson(req));
  if (!parsed.success) return fail(400, 'invalid_provider');
  const { provider } = parsed.data;
  if (isRealData()) {
    if (!(await oauthProviders())[provider]) return fail(503, 'coming_soon', 'Coming soon');
    try {
      const sb = await createUserClient();
      const { data, error } = await sb.auth.signInWithOAuth({
        provider,
        options: { redirectTo: authCallbackUrl(withSource(safePath(parsed.data.next, '/app'), parsed.data.src)), skipBrowserRedirect: true },
      });
      if (error || !data.url) {
        console.error('[auth/oauth]', error?.code, error?.message);
        return fail(503, 'unavailable', 'Sign-in is unavailable right now');
      }
      return ok({ ok: true, url: data.url });
    } catch (e) {
      console.error('[auth/oauth]', e instanceof Error ? e.message : e);
      return fail(503, 'unavailable', 'Sign-in is unavailable right now');
    }
  }
  await latency(500, 900);
  await setSession(DEMO_USERS.pro);
  return ok({ ok: true, userId: DEMO_USERS.pro, provider });
}

/**
 * The sign-up source rides inside `next` (?vsrc=…), so the callback URL keeps the same shape the Supabase redirect
 * allow-list already accepts; the callback reads it, records it for a new account and removes it before redirecting.
 */
function withSource(next: string, src: unknown): string {
  const a = sanitizeAttribution(src);
  if (!a) return next;
  const v = encodeURIComponent(encodeAttribution(a));
  const out = `${next}${next.includes('?') ? '&' : '?'}vsrc=${v}`;
  return out.length <= 500 ? out : next;
}
