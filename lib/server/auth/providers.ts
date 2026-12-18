import 'server-only';
import { isRealData, supabasePublic } from '@/lib/env';
import { createUserClient } from '@/lib/supabase/server';

export type OAuthProvider = 'google' | 'apple';
export type ProviderState = Record<OAuthProvider, boolean>;

const TTL_MS = 5 * 60_000;
const g = globalThis as unknown as { __vinomProviders?: { at: number; value: ProviderState } };

/**
 * Which "Continue with …" buttons work.
 * - Google: on when the provider is enabled in this Supabase project (Auth settings, cached 5 min).
 * - Apple: prepared but locked — needs BOTH the provider enabled in Supabase AND the `auth.apple`
 *   feature flag switched on by an admin.
 * Demo mode: both buttons work (they sign in as the demo user).
 */
export async function oauthProviders(): Promise<ProviderState> {
  if (!isRealData()) return { google: true, apple: true };
  if (g.__vinomProviders && Date.now() - g.__vinomProviders.at < TTL_MS) return g.__vinomProviders.value;
  const off: ProviderState = { google: false, apple: false };
  const { url, key } = supabasePublic();
  if (!url || !key) return off;
  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!res.ok) return off;
    const ext = ((await res.json()) as { external?: Record<string, boolean> }).external ?? {};
    let appleFlag = false;
    if (ext.apple) {
      const sb = await createUserClient();
      const { data } = await sb.from('feature_flags').select('enabled').eq('key', 'auth.apple').maybeSingle();
      appleFlag = data?.enabled === true;
    }
    const value = { google: ext.google === true, apple: ext.apple === true && appleFlag };
    g.__vinomProviders = { at: Date.now(), value };
    return value;
  } catch (e) {
    console.error('[auth/providers]', e instanceof Error ? e.message : e);
    return off;
  }
}
