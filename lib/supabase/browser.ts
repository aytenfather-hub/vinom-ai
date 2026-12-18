'use client';
import { createBrowserClient } from '@supabase/ssr';
import { supabasePublic } from '@/lib/env';
import type { Database } from './types';

/** Browser client (publishable key + the user's session). RLS decides what it can see. */
let client: ReturnType<typeof createBrowserClient<Database>> | undefined;
export function getBrowserClient() {
  const { url, key } = supabasePublic();
  if (!url || !key) return null;
  client ??= createBrowserClient<Database>(url, key);
  return client;
}
