import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { siteUrl } from '@/lib/env';
import { pathPrefix } from '@/i18n/routing';
import { getPlan } from '@/config/plans';
import type { PlanId } from '@/lib/types';
import { money } from './service';
import { planProduct } from './catalog';

type Locale = 'en' | 'ar';
const DAY = 864e5;
export const RENEWAL_NOTICE_DAYS = 14; // yearly plans: reminder two weeks before the renewal
export const TRIAL_NOTICE_DAYS = 3;
export const LOW_CREDITS = 20;

/** Which month (0-11) of a yearly period `now` falls in. Month 0 credits come with the invoice. */
export function yearlyMonthIndex(periodEnd: Date, now: Date): number {
  const start = new Date(periodEnd);
  start.setUTCFullYear(start.getUTCFullYear() - 1);
  if (now < start || now >= periodEnd) return -1;
  let k = 0;
  for (;;) {
    const next = new Date(start);
    next.setUTCMonth(start.getUTCMonth() + k + 1);
    if (next > now) return Math.min(k, 11);
    k++;
  }
}

async function recipient(userId: string) {
  const sb = createServiceClient();
  const [{ data: prof }, auth] = await Promise.all([sb.from('profiles').select('display_name, locale, status').eq('user_id', userId).maybeSingle(), sb.auth.admin.getUserById(userId)]);
  const email = auth.data.user?.email;
  if (!email || prof?.status === 'banned') return null;
  return { email, name: prof?.display_name ?? null, locale: (prof?.locale === 'ar' ? 'ar' : 'en') as Locale };
}

/** Claims the (kind, ref) slot first, so two cron runs never send the same reminder; frees it again if the send fails. */
async function sendOnce(userId: string, kind: 'renewal' | 'trial_ending' | 'low_credits' | 'credits_out', ref: string, build: (r: NonNullable<Awaited<ReturnType<typeof recipient>>>) => Promise<{ subject: string; html: string; text: string }>) {
  const sb = createServiceClient();
  const { data: claim, error } = await sb.from('billing_reminders').insert({ user_id: userId, kind, ref }).select('id').maybeSingle();
  if (error) {
    if (error.code === '23505') return false;
    throw error;
  }
  try {
    const r = await recipient(userId);
    if (!r) return false;
    const mail = await build(r);
    const { sendEmail } = await import('@/lib/server/email/resend');
    await sendEmail({ to: r.email, ...mail, idempotencyKey: `reminder:${kind}:${ref}`, tags: { kind } }, 8000);
    return true;
  } catch (e) {
    if (claim) await sb.from('billing_reminders').delete().eq('id', claim.id);
    throw e;
  }
}

export async function runBillingReminders(now = new Date()) {
  const sb = createServiceClient();
  const { renderLayout } = await import('@/lib/server/email/templates');
  const tpl = await import('@/lib/server/email/billing-templates');
  const billingUrl = (l: Locale) => `${siteUrl()}${pathPrefix(l)}/app/settings/billing`;
  const out = { renewal: 0, trial: 0, low: 0, out: 0, yearlyCredits: 0, errors: 0 };

  const { data: subs, error } = await sb
    .from('subscriptions')
    .select('user_id, plan_id, interval, status, current_period_end, cancel_at_period_end, trial_end, price_minor, currency, stripe_subscription_id')
    .not('stripe_subscription_id', 'is', null)
    .neq('plan_id', 'free');
  if (error) throw error;

  for (const s of subs ?? []) {
    try {
      const plan = getPlan(s.plan_id as PlanId);
      const end = new Date(s.current_period_end);
      const amount = s.price_minor ?? planProduct(s.plan_id, s.interval)?.amountMinor ?? 0;
      const currency = s.currency ?? 'USD';
      // 1) yearly renewal reminder
      if (s.interval === 'year' && s.status === 'active' && !s.cancel_at_period_end && end.getTime() - now.getTime() <= RENEWAL_NOTICE_DAYS * DAY && end > now) {
        if (await sendOnce(s.user_id, 'renewal', `${s.stripe_subscription_id}:${s.current_period_end}`, async (r) =>
          renderLayout(r.locale, siteUrl(), tpl.renewalReminderEmail(r.locale, { name: r.name, planName: plan.name[r.locale], amountText: money(amount, currency, r.locale), renewsOn: end, interval: 'yearly', manageUrl: billingUrl(r.locale) })),
        )) out.renewal++;
      }
      // 2) free trial about to turn into a paid plan
      if (s.status === 'trialing' && s.trial_end && !s.cancel_at_period_end) {
        const t = new Date(s.trial_end);
        if (t > now && t.getTime() - now.getTime() <= TRIAL_NOTICE_DAYS * DAY) {
          if (await sendOnce(s.user_id, 'trial_ending', `${s.stripe_subscription_id}:${s.trial_end}`, async (r) =>
            renderLayout(r.locale, siteUrl(), tpl.trialEndingEmail(r.locale, { name: r.name, planName: plan.name[r.locale], amountText: money(amount, currency, r.locale), chargesOn: t, manageUrl: billingUrl(r.locale) })),
          )) out.trial++;
        }
      }
      // 3) yearly plans get their credits month by month
      if (s.interval === 'year' && (s.status === 'active' || s.status === 'trialing')) {
        const k = yearlyMonthIndex(end, now);
        for (let m = 1; m <= k; m++) {
          const { error: gErr } = await sb.rpc('grant_credits', {
            p_user: s.user_id, p_amount: plan.monthlyCredits, p_kind: 'subscription',
            p_description: `${plan.name.en} plan · month ${m + 1} credits`, p_ref: `yearly:${s.stripe_subscription_id}:${s.current_period_end}:${m}`,
          });
          if (!gErr) out.yearlyCredits++;
          else if (gErr.code !== '23505') throw gErr;
        }
      }
    } catch (e) {
      out.errors++;
      console.error('[billing-reminders] sub', s.user_id.slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : e);
    }
  }

  // 4) balance alerts, only for people who have paid us (account notices, not marketing): once a month at most
  const { data: payers } = await sb.from('billing_documents').select('user_id').eq('kind', 'invoice').eq('livemode', true).limit(5000);
  const ids = [...new Set((payers ?? []).map((p) => p.user_id))];
  const month = now.toISOString().slice(0, 7);
  for (let i = 0; i < ids.length; i += 200) {
    const { data: wallets } = await sb.from('wallets').select('user_id, balance').in('user_id', ids.slice(i, i + 200)).lte('balance', LOW_CREDITS);
    for (const w of wallets ?? []) {
      try {
        if (w.balance <= 0) {
          if (await sendOnce(w.user_id, 'credits_out', `${w.user_id}:${month}`, async (r) => renderLayout(r.locale, siteUrl(), tpl.creditsExhaustedEmail(r.locale, { name: r.name, topUpUrl: billingUrl(r.locale) })))) out.out++;
        } else if (await sendOnce(w.user_id, 'low_credits', `${w.user_id}:${month}`, async (r) => renderLayout(r.locale, siteUrl(), tpl.lowCreditsEmail(r.locale, { name: r.name, balance: w.balance, topUpUrl: billingUrl(r.locale) })))) out.low++;
      } catch (e) {
        out.errors++;
        console.error('[billing-reminders] wallet', w.user_id.slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : e);
      }
    }
  }
  return out;
}
