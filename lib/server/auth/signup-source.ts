import 'server-only';
import { isRealData } from '@/lib/env';
import { createServiceClient } from '@/lib/supabase/admin';
import type { Attribution } from '@/lib/attribution';
import { internalUserIds } from '@/lib/server/billing/internal';

export type SignupMethod = 'email' | 'google' | 'apple';
type Row = Attribution & { userId: string; method: SignupMethod; at: string };

const g = globalThis as unknown as { __vinomSignupSources?: Row[] };
const demoRows = () => (g.__vinomSignupSources ??= []);

/** Records where a new account came from. Best effort: never throws, never blocks sign-up. */
export async function recordSignupSource(userId: string, method: SignupMethod, a: Attribution | null): Promise<void> {
  const src: Attribution = a ?? { source: 'direct' };
  try {
    if (!isRealData()) {
      if (!demoRows().some((r) => r.userId === userId)) demoRows().unshift({ ...src, userId, method, at: new Date().toISOString() });
      return;
    }
    const { error } = await createServiceClient().from('signup_sources').upsert({
      user_id: userId, source: src.source, medium: src.medium ?? null, campaign: src.campaign ?? null, content: src.content ?? null,
      term: src.term ?? null, referrer_host: src.referrer ?? null, landing_path: src.landing ?? null, method,
    }, { onConflict: 'user_id', ignoreDuplicates: true });
    if (error) throw error;
  } catch (e) {
    console.warn('[signup-source] not recorded', (e as Error)?.message?.slice(0, 160));
  }
}

export type SourceReport = {
  days: number; total: number;
  bySource: { source: string; signups: number; email: number; oauth: number }[];
  byCampaign: { source: string; medium: string | null; campaign: string; signups: number }[];
  byDay: { day: string; signups: number }[];
};

/** Sign-ups per source / campaign / day for the last `days` days. */
export async function signupSourceReport(days: number): Promise<SourceReport> {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  let rows: { source: string; medium: string | null; campaign: string | null; method: string; at: string }[];
  if (isRealData()) {
    const [{ data, error }, internal] = await Promise.all([
      createServiceClient().from('signup_sources').select('user_id, source, medium, campaign, method, created_at')
        .gte('created_at', since).order('created_at', { ascending: false }).limit(20000),
      internalUserIds(),
    ]);
    if (error) throw error;
    // internal accounts (the owner's own) are not counted in analytics
    rows = (data ?? []).filter((r) => !internal.has(r.user_id)).map((r) => ({ source: r.source, medium: r.medium, campaign: r.campaign, method: r.method, at: r.created_at }));
  } else {
    rows = demoRows().filter((r) => r.at >= since).map((r) => ({ source: r.source, medium: r.medium ?? null, campaign: r.campaign ?? null, method: r.method, at: r.at }));
  }
  const src = new Map<string, { signups: number; email: number; oauth: number }>();
  const camp = new Map<string, { source: string; medium: string | null; campaign: string; signups: number }>();
  const day = new Map<string, number>();
  for (const r of rows) {
    const s = src.get(r.source) ?? { signups: 0, email: 0, oauth: 0 };
    s.signups++; if (r.method === 'email') s.email++; else s.oauth++;
    src.set(r.source, s);
    if (r.campaign) {
      const k = `${r.source}|${r.medium ?? ''}|${r.campaign}`;
      const c = camp.get(k) ?? { source: r.source, medium: r.medium, campaign: r.campaign, signups: 0 };
      c.signups++; camp.set(k, c);
    }
    const d = r.at.slice(0, 10);
    day.set(d, (day.get(d) ?? 0) + 1);
  }
  return {
    days, total: rows.length,
    bySource: [...src.entries()].map(([source, v]) => ({ source, ...v })).sort((a, b) => b.signups - a.signups),
    byCampaign: [...camp.values()].sort((a, b) => b.signups - a.signups).slice(0, 100),
    byDay: [...day.entries()].map(([d, n]) => ({ day: d, signups: n })).sort((a, b) => a.day.localeCompare(b.day)),
  };
}
