import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import type { User } from '@/lib/types';

/**
 * "Download my data" for a real account (Privacy policy §8: access + portability, machine-readable JSON).
 * Service role on the server, so every query below is filtered by the signed-in user's id on the table's owner
 * column — nothing of other users is read. Files are listed by their storage path (no signed links). Secrets and
 * internal fields are left out: API key hashes, MFA codes, Stripe ids, provider costs, other people's ids.
 */
type Res = { data: Record<string, unknown>[] | Record<string, unknown> | null; error: { message: string } | null };
interface Q extends PromiseLike<Res> {
  select(cols: string): Q;
  eq(col: string, v: string): Q;
  order(col: string, o?: { ascending?: boolean }): Q;
  range(from: number, to: number): Q;
  maybeSingle(): PromiseLike<Res>;
}
type Loose = { from(table: string): Q };

const PAGE = 1000;
const MAX_ROWS = 50_000;

/** Tables exported as lists: [key in the file, table, columns, owner column, order column]. */
const LISTS: [string, string, string, string, string][] = [
  ['subscriptions', 'subscriptions', 'id, plan_id, status, interval, currency, price_minor, current_period_end, cancel_at_period_end, trial_end, extra_concurrency, created_at, updated_at', 'user_id', 'created_at'],
  ['creditLedger', 'credit_ledger', 'id, kind, amount, balance_after, status, description, ref, created_at', 'user_id', 'created_at'],
  ['generations', 'generations', 'id, tool, model_slug, prompt, negative_prompt, params, inputs, outputs, cost, status, error, favorite, published, refunded, project_id, created_at, started_at, finished_at, deleted_at', 'user_id', 'created_at'],
  ['assets', 'assets', 'id, kind, source, name, storage_path, thumb_path, mime_type, width, height, duration_sec, size_bytes, favorite, folder_id, generation_id, trashed_at, created_at', 'user_id', 'created_at'],
  ['folders', 'folders', 'id, name, parent_id, created_at', 'user_id', 'created_at'],
  ['projects', 'projects', 'id, name, kind, description, cover_path, data, created_at, updated_at', 'user_id', 'created_at'],
  ['projectMemberships', 'project_members', 'project_id, role, accepted, email, invited_at', 'user_id', 'invited_at'],
  ['characters', 'characters', 'id, handle, name, description, status, consent_at, cover_path, generation_id, created_at', 'user_id', 'created_at'],
  ['characterImages', 'character_images', 'id, character_id, asset_id, storage_path, created_at', 'user_id', 'created_at'],
  ['billingOrders', 'billing_orders', 'id, kind, plan_id, pack_id, interval, credits, amount_minor, currency, status, livemode, consent_at, consent_text, immediate_access_consent, terms_version, paid_at, created_at', 'user_id', 'created_at'],
  ['billingDocuments', 'billing_documents', 'id, kind, number, year, seq, issued_at, currency, total_minor, order_id, original_id, livemode', 'user_id', 'issued_at'],
  ['invoices', 'invoices', 'id, number, description, amount_usd, tax_usd, status, created_at', 'user_id', 'created_at'],
  ['reportsFiled', 'reports', 'id, generation_id, reason, details, status, created_at', 'reporter_id', 'created_at'],
  ['notifications', 'notifications', 'id, kind, title, body, href, read, created_at', 'user_id', 'created_at'],
  ['supportTickets', 'support_tickets', 'id, category, subject, body, messages, status, created_at', 'user_id', 'created_at'],
  ['apiKeys', 'api_keys', 'id, name, prefix, created_at, last_used_at, revoked_at', 'user_id', 'created_at'],
  ['referralsMade', 'referrals', 'code, status, credits_awarded, created_at', 'referrer_id', 'created_at'],
  ['likes', 'likes', 'generation_id, created_at', 'user_id', 'created_at'],
  ['comments', 'comments', 'id, generation_id, body, hidden, created_at', 'user_id', 'created_at'],
  ['following', 'follows', 'followee_id, created_at', 'follower_id', 'created_at'],
  ['agentConversations', 'agent_conversations', 'id, title, stage, data, created_at, updated_at', 'user_id', 'created_at'],
  ['productAds', 'product_ads', 'id, title, brief, status, aspect, locale, outputs, created_at, updated_at', 'user_id', 'created_at'],
];

/** One row per user: [key, table, columns, owner column]. */
const SINGLES: [string, string, string, string][] = [
  ['profile', 'profiles', 'user_id, username, display_name, bio, links, locale, is_public, avatar_path, role, status, created_at, updated_at, onboarded_at, deletion_requested_at', 'user_id'],
  ['wallet', 'wallets', 'balance, held, lifetime_spent, last_daily_grant, updated_at', 'user_id'],
  ['billingProfile', 'billing_profiles', 'full_name, company_name, company_address, country, updated_at', 'user_id'],
  ['brandKit', 'brand_kits', 'name, colors, heading_font, body_font, tone, use_in_prompts, logo_asset_id, updated_at', 'user_id'],
];

/** The owner column is read too, checked against the user (belt and braces), then dropped unless it was asked for. */
const withOwner = (cols: string, owner: string) => (cols.split(',').map((c) => c.trim()).includes(owner) ? cols : `${cols}, ${owner}`);
function mineOnly(row: Record<string, unknown>, cols: string, owner: string, uid: string) {
  if (row[owner] !== uid) return null;
  if (cols.split(',').map((c) => c.trim()).includes(owner)) return row;
  const { [owner]: _drop, ...rest } = row;
  return rest;
}

async function list(sb: Loose, table: string, cols: string, owner: string, order: string, uid: string) {
  const out: Record<string, unknown>[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await sb.from(table).select(withOwner(cols, owner)).eq(owner, uid).order(order, { ascending: true }).range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    const rows = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
    for (const r of rows) { const m = mineOnly(r, cols, owner, uid); if (m) out.push(m); }
    if (rows.length < PAGE) break;
  }
  return out;
}

/** Server-only keys in generation params (start with "_": watermark flag, reviewer state with provider costs). */
const publicParams = (p: unknown) => (p && typeof p === 'object' ? Object.fromEntries(Object.entries(p as Record<string, unknown>).filter(([k]) => !k.startsWith('_'))) : p);

export async function exportUserDataReal(user: Pick<User, 'id' | 'email' | 'createdAt' | 'emailVerified'>) {
  const sb = createServiceClient() as unknown as Loose;
  const uid = user.id;
  const singles = await Promise.all(SINGLES.map(async ([key, table, cols, owner]) => {
    const { data, error } = await sb.from(table).select(withOwner(cols, owner)).eq(owner, uid).maybeSingle();
    if (error) throw new Error(`${table}: ${error.message}`);
    const row = data && !Array.isArray(data) ? mineOnly(data as Record<string, unknown>, cols, owner, uid) : null;
    return [key, row] as const;
  }));
  const lists = await Promise.all(LISTS.map(async ([key, table, cols, owner, order]) => [key, await list(sb, table, cols, owner, order, uid)] as const));
  const data: Record<string, unknown> = Object.fromEntries([...singles, ...lists]);

  const { data: prefs } = await sb.from('profiles').select('preferences, user_id').eq('user_id', uid).maybeSingle();
  data.generations = (data.generations as Record<string, unknown>[]).map((g) => ({ ...g, params: publicParams(g.params) }));
  // staff replies keep their text but not the staff member's name
  data.supportTickets = (data.supportTickets as Record<string, unknown>[]).map((t) => ({
    ...t,
    messages: Array.isArray(t.messages) ? (t.messages as Record<string, unknown>[]).filter((m) => typeof m.body === 'string' && m.body).map((m) => ({ from: m.from === 'staff' ? 'staff' : 'you', body: m.body, at: m.at })) : [],
  }));

  return {
    format: 'vinom-export/2',
    exportedAt: new Date().toISOString(),
    notes: 'Your VINOM account data. Files are listed by their storage path; download them from your Library while signed in.',
    account: { id: uid, email: user.email, createdAt: user.createdAt, emailVerified: user.emailVerified },
    preferences: prefs && !Array.isArray(prefs) && prefs.user_id === uid ? prefs.preferences ?? null : null,
    ...data,
  };
}
