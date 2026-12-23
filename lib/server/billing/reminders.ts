import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { siteUrl } from '@/lib/env';
import { pathPrefix } from '@/i18n/routing';
import { getPlan } from '@/config/plans';
import type { PlanId } from '@/lib/types';
import { money } from './service';
import { planProduct } from './catalog';
import { plans, TRIAL_DAYS, TRIAL_NOTICE_DAYS as TRIAL_CREDIT_NOTICE_DAYS } from '@/config/plans';
import { trialOn } from '@/lib/server/auth/credits-real';
import { featureOn } from '@/lib/server/gen/agents';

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
async function sendOnce(userId: string, kind: 'renewal' | 'trial_ending' | 'low_credits' | 'credits_out' | 'trial_credits_ending' | 'trial_credits_expired' | 'trial_credits_out', ref: string, build: (r: NonNullable<Awaited<ReturnType<typeof recipient>>>) => Promise<{ subject: string; html: string; text: string }>) {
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
  const out = { renewal: 0, trial: 0, low: 0, out: 0, yearlyCredits: 0, trialEnding: 0, trialExpired: 0, trialOut: 0, errors: 0 };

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

  // 5) free trial credits (switch credits.trial_v1): expire what is past its date, then the three notices, each once
  if (await trialOn()) await runTrialNotices(now, out);
  return out;
}

/** "$9" — the cheapest paid plan per month, from config/plans (the price Stripe charges). */
function fromPrice(l: Locale) {
  const cheapest = plans.filter((p) => p.priceMonthly > 0).sort((a, b) => a.priceMonthly - b.priceMonthly)[0];
  const product = cheapest ? planProduct(cheapest.id, 'month') : null;
  return product ? money(product.amountMinor, 'USD', l) : '';
}

async function runTrialNotices(now: Date, out: { trialEnding: number; trialExpired: number; trialOut: number; errors: number }) {
  const sb = createServiceClient();
  // while plans can't be bought on the site (payments.live off) the emails name no price and link to the app
  const canPay = await featureOn('payments.live').catch(() => false);
  const price = (l: Locale) => (canPay ? fromPrice(l) : '');
  const { renderLayout } = await import('@/lib/server/email/templates');
  const tpl = await import('@/lib/server/email/billing-templates');
  const url = (l: Locale, path: string) => `${siteUrl()}${pathPrefix(l)}${path}`;
  const note = (what: string, userId: string, e: unknown) => {
    out.errors++;
    console.error(`[billing-reminders] trial ${what}`, userId.slice(0, 8), e instanceof Error ? e.message.slice(0, 160) : e);
  };

  // a) the day it ends: remove what is left (ledger row each), and say so once if something was lost
  const { data: expired, error: xErr } = await sb.rpc('expire_trial_credits');
  if (xErr) throw xErr;
  for (const x of expired ?? []) {
    if (x.amount <= 0) continue;
    try {
      const { count } = await sb.from('generations').select('id', { count: 'exact', head: true }).eq('user_id', x.user_id).eq('status', 'succeeded');
      if (await sendOnce(x.user_id, 'trial_credits_expired', `trial:${x.user_id}`, async (r) =>
        renderLayout(r.locale, siteUrl(), tpl.trialCreditsExpiredEmail(r.locale, { name: r.name, expired: x.amount, made: count ?? 0, days: TRIAL_DAYS, fromPrice: price(r.locale), plansUrl: url(r.locale, '/pricing'), libraryUrl: url(r.locale, '/app/library'), appUrl: url(r.locale, '/app') })),
      )) out.trialExpired++;
    } catch (e) {
      note('expired', x.user_id, e);
    }
  }

  // b) 3 days before the end, if trial credits are left
  const soon = new Date(now.getTime() + TRIAL_CREDIT_NOTICE_DAYS * DAY).toISOString();
  const { data: ending, error: eErr } = await sb.from('wallets').select('user_id, balance, trial_balance, trial_expires_at')
    .gt('trial_balance', 0).gt('trial_expires_at', now.toISOString()).lte('trial_expires_at', soon).limit(2000);
  if (eErr) throw eErr;
  for (const w of ending ?? []) {
    const left = Math.min(w.trial_balance, w.balance);
    if (left <= 0 || !w.trial_expires_at) continue;
    try {
      if (await sendOnce(w.user_id, 'trial_credits_ending', `trial:${w.user_id}`, async (r) =>
        renderLayout(r.locale, siteUrl(), tpl.trialCreditsEndingEmail(r.locale, { name: r.name, balance: left, expiresOn: w.trial_expires_at as string, fromPrice: price(r.locale), startUrl: url(r.locale, '/app'), plansUrl: url(r.locale, '/pricing') })),
      )) out.trialEnding++;
    } catch (e) {
      note('ending', w.user_id, e);
    }
  }

  // c) used up before the end: a running trial with nothing left in the wallet
  const { data: running, error: rErr } = await sb.from('credit_trials').select('user_id').is('expired_at', null).gt('expires_at', now.toISOString()).limit(5000);
  if (rErr) throw rErr;
  const ids = (running ?? []).map((t) => t.user_id);
  for (let i = 0; i < ids.length; i += 200) {
    const { data: empty } = await sb.from('wallets').select('user_id').in('user_id', ids.slice(i, i + 200)).lte('balance', 0);
    for (const w of empty ?? []) {
      try {
        if (await sendOnce(w.user_id, 'trial_credits_out', `trial:${w.user_id}`, async (r) =>
          renderLayout(r.locale, siteUrl(), tpl.trialCreditsOutEmail(r.locale, { name: r.name, fromPrice: price(r.locale), plansUrl: url(r.locale, '/pricing'), appUrl: url(r.locale, '/app') })),
        )) out.trialOut++;
      } catch (e) {
        note('out', w.user_id, e);
      }
    }
  }
}
