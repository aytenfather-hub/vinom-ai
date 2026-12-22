import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { listR2UserObjects, removeObjects } from '@/lib/server/storage';

export const DELETION_GRACE_DAYS = 30;
const BUCKETS = ['uploads', 'generations', 'avatars'] as const;

type Db = ReturnType<typeof createServiceClient>;

/** Every file path under `prefix` in a bucket (Storage lists one folder level at a time). */
async function listAll(db: Db, bucket: string, prefix: string, depth = 0): Promise<string[]> {
  if (depth > 6) return [];
  const out: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error) throw error;
    for (const item of data ?? []) {
      const path = `${prefix}/${item.name}`;
      if (item.id) out.push(path); // a file; folders have no id
      else out.push(...(await listAll(db, bucket, path, depth + 1)));
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Erases one account: its files first (Storage refuses to delete a user who still owns files), then the user. */
export async function purgeAccount(userId: string) {
  const db = createServiceClient();
  // a paid plan still running at erasure is ended now, so the card is never charged for a deleted account
  const { data: sub } = await db.from('subscriptions').select('stripe_subscription_id').eq('user_id', userId).maybeSingle();
  if (sub?.stripe_subscription_id) {
    const { stripe } = await import('@/lib/server/billing/stripe');
    await stripe('DELETE', `/subscriptions/${sub.stripe_subscription_id}`).catch((e: { status?: number }) => {
      if (e?.status !== 404) throw e; // already gone at Stripe
    });
  }
  for (const bucket of BUCKETS) {
    const paths = await listAll(db, bucket, userId);
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await db.storage.from(bucket).remove(paths.slice(i, i + 100));
      if (error) throw error;
    }
    // files stored in R2 (when it is on): the same folder there
    const inR2 = await listR2UserObjects(bucket, userId);
    if (inR2.length) await removeObjects(bucket, inR2);
  }
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) throw error;
}

/** Accounts whose deletion was requested more than 30 days ago and not cancelled by signing in again. */
export async function purgeDueAccounts(limit = 25) {
  const db = createServiceClient();
  const due = new Date(Date.now() - DELETION_GRACE_DAYS * 864e5).toISOString();
  const { data, error } = await db.from('profiles').select('user_id').not('deletion_requested_at', 'is', null).lt('deletion_requested_at', due).limit(limit);
  if (error) throw error;
  const result = { purged: 0, failed: 0 };
  for (const { user_id } of data ?? []) {
    try {
      await purgeAccount(user_id);
      result.purged++;
    } catch (e) {
      result.failed++;
      console.error('[purge] account', user_id, e instanceof Error ? e.message : e);
    }
  }
  if (result.failed) {
    await db.rpc('raise_admin_alert', { p_kind: 'account_purge_failed', p_severity: 'warning', p_title: `${result.failed} account deletion(s) failed`, p_details: result, p_dedupe: `purge:${new Date().toISOString().slice(0, 10)}` });
  }
  return result;
}
