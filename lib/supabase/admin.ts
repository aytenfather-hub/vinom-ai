import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { NotConfiguredError, serverSecret, supabasePublic } from '@/lib/env';
import type { Database } from './types';

/**
 * Service-role client: BYPASSES RLS. Server only, and only for what users may not do themselves:
 * credit functions, inserting generations after the server priced them, webhooks, admin actions
 * (each audited). Every call site must already have checked who the caller is and what they own.
 */
let cached: SupabaseClient<Database> | undefined;
export function createServiceClient(): SupabaseClient<Database> {
  if (cached) return cached;
  const { url } = supabasePublic();
  if (!url) throw new NotConfiguredError('supabase');
  cached = createClient<Database>(url, serverSecret('SUPABASE_SECRET_KEY', 'supabase'), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return cached;
}
