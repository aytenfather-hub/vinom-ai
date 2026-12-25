'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { plans } from '@/config/plans';

/**
 * The server stores ledger / invoice descriptions as short English system strings
 * (e.g. "Generation · Ember Motion 2", "Pro plan · monthly"). This hook renders them
 * in the UI language. Unknown strings (e.g. free-text admin notes) pass through.
 */
export function useSystemText() {
  const t = useTranslations('credits.desc');
  const locale = useLocale();
  return React.useCallback(
    (s: string | undefined | null): string => {
      if (!s) return '';
      const planName = (en: string) => {
        const p = plans.find((x) => x.name.en.toLowerCase() === en.toLowerCase());
        return p ? (locale === 'ar' ? p.name.ar : p.name.en) : en;
      };
      const interval = (v: string) => (v === 'yearly' || v === 'monthly' ? t(`interval.${v}`) : v);
      const reason = (r: string) => (r === 'generation failed' || r === 'failed' ? t('reason.failed') : r === 'canceled' || r === 'cancelled' ? t('reason.canceled') : r);
      let m: RegExpMatchArray | null;
      if ((m = s.match(/^Generation · (.+)$/))) return t('generation', { name: m[1] });
      if ((m = s.match(/^Refunded · (.+)$/))) return t('refunded', { reason: reason(m[1]) });
      if ((m = s.match(/^Top-up · (\d+) \+ (\d+) bonus credits$/))) return t('topupBonus', { n: Number(m[1]), bonus: Number(m[2]) });
      if ((m = s.match(/^Top-up · (\d+) credits$/))) return t('topup', { n: Number(m[1]) });
      if ((m = s.match(/^(\w+) plan · (\w+)$/))) return t('plan', { plan: planName(m[1]), interval: interval(m[2]) });
      if ((m = s.match(/^(\w+) plan — monthly credits$/))) return t('planCredits', { plan: planName(m[1]) });
      if ((m = s.match(/^Admin adjustment · (.+)$/))) return t('adjust', { reason: m[1] });
      if ((m = s.match(/^Refund (\S+) · purchased credits reversed$/))) return t('reversed', { number: m[1] });
      if ((m = s.match(/^Free trial credits · expire (\d{4}-\d{2}-\d{2})$/)))
        return t('trial', { date: new Intl.DateTimeFormat(locale === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${m[1]}T00:00:00Z`)) });
      if (s === 'Free trial credits expired') return t('trialExpired');
      if (s === 'Daily free credits') return t('daily');
      if (s === 'Welcome gift') return t('welcome');
      return s;
    },
    [t, locale],
  );
}
