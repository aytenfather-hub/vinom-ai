import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies, headers } from 'next/headers';
import { NotConfiguredError, supabasePublic } from '@/lib/env';
import type { Database } from './types';
import { forwardedClientHeaders } from './forward';

/**
 * Supabase client acting AS THE SIGNED-IN USER (their JWT from the auth cookies).
 * Every query runs under RLS — this is the default client for reading/writing user data.
 */
export async function createUserClient() {
  const { url, key } = supabasePublic();
  if (!url || !key) throw new NotConfiguredError('supabase');
  const store = await cookies();
  const h = await headers();
  return createServerClient<Database>(url, key, {
    global: { headers: forwardedClientHeaders(h) },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Server Components cannot set cookies; the proxy refreshes the session instead.
        }
      },
    },
  });
}
