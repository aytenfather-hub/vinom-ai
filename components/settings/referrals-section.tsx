'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Copy, Loader2, Send, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge, DemoTag } from '@/components/ui/badge';
import { Field, Input } from '@/components/ui/input';
import { Credits } from '@/components/ui/spark';
import { XIcon } from '@/components/ui/icon';
import { useInviteReferral, useReferrals } from '@/lib/api/settings';
import { referralInviteSchema } from './schemas';
import { SectionHeader, SectionSkeleton, SettingsCard, apiErrorKey, useCopy, useErrorText } from './kit';
import { fmtDate, fmtNumber } from '@/lib/utils';

export function ReferralsSection() {
  const t = useTranslations('settings');
  const locale = useLocale();
  const err = useErrorText();
  const copy = useCopy();
  const ref = useReferrals();
  const invite = useInviteReferral();
  const [email, setEmail] = React.useState('');
  const [emailErr, setEmailErr] = React.useState<string>();
  if (!ref.data) return <><SectionHeader title={t('nav.referrals')} description={t('referrals.subtitle', { n: 50 })} /><SectionSkeleton /></>;
  const d = ref.data;
  const shareText = t('referrals.shareText', { n: d.rewardPerPaid });
  const share = async () => {
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: 'VINOM AI', text: shareText, url: d.link }); } catch { /* dismissed */ }
    } else copy(d.link, t('referrals.linkCopied'));
  };
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = referralInviteSchema.safeParse({ email });
    if (!r.success) { setEmailErr(r.error.issues[0]?.message); return; }
    try { await invite.mutateAsync(r.data.email); toast.success(t('referrals.invited', { email: r.data.email })); setEmail(''); setEmailErr(undefined); }
    catch (x) { setEmailErr(apiErrorKey(x)); }
  };
  const stats = [
    { k: 'invited', v: fmtNumber(d.stats.invited, locale) },
    { k: 'joined', v: fmtNumber(d.stats.joined, locale) },
    { k: 'converted', v: fmtNumber(d.stats.converted, locale) },
    { k: 'earned', v: <Credits value={fmtNumber(d.stats.earned, locale)} sparkClassName="text-ember-ink" /> },
  ];

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader title={t('nav.referrals')} description={t('referrals.subtitle', { n: d.rewardPerPaid })} />

      <SettingsCard title={t('referrals.yourLink')} testId="referral-link">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input readOnly value={d.link} dir="ltr" className="text-start font-mono text-[13px]" aria-label={t('referrals.yourLink')} onFocus={(e) => e.currentTarget.select()} data-testid="referral-url" />
            <div className="flex gap-2">
              <Button onClick={() => copy(d.link, t('referrals.linkCopied'))} data-testid="copy-referral-link"><Copy />{t('copy')}</Button>
              <Button variant="outline" onClick={share} data-testid="share-referral"><Share2 />{t('referrals.share')}</Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 t-caption text-text-muted">
            <span>{t('referrals.code')}</span>
            <button type="button" onClick={() => copy(d.code, t('referrals.codeCopied'))} className="inline-flex h-8 items-center gap-1.5 rounded-sm bg-surface-2 px-2 font-mono text-[13px] text-text hover:bg-surface-3" dir="ltr" data-testid="referral-code">
              {d.code}<Copy className="size-3.5 text-text-muted" />
            </button>
            <a className="inline-flex h-8 items-center gap-1.5 rounded-sm px-2 hover:bg-surface-2 hover:text-text" href={`https://x.com/intent/post?text=${encodeURIComponent(`${shareText} ${d.link}`)}`} target="_blank" rel="noopener noreferrer"><XIcon className="size-3.5" />X</a>
            <a className="inline-flex h-8 items-center gap-1.5 rounded-sm px-2 hover:bg-surface-2 hover:text-text" href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${d.link}`)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
          </div>
        </div>
      </SettingsCard>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="referral-stats">
        {stats.map((s) => (
          <div key={s.k} className="rounded-lg border border-line bg-surface-1 p-4">
            <p className="t-caption text-text-muted">{t(`referrals.stats.${s.k}`)}</p>
            <p className="mt-1 font-mono text-[24px] font-semibold text-text">{s.v}</p>
          </div>
        ))}
      </div>

      <SettingsCard title={t('referrals.inviteTitle')} description={t('referrals.inviteHint')}>
        <form onSubmit={send} className="flex flex-col gap-2 sm:flex-row sm:items-start" noValidate>
          <Field htmlFor="ref-email" error={err(emailErr)} className="flex-1">
            <Input id="ref-email" type="email" dir="ltr" className="text-start" placeholder="friend@example.com" value={email} onChange={(e) => { setEmail(e.target.value); setEmailErr(undefined); }} aria-label={t('referrals.inviteTitle')} aria-invalid={!!emailErr} data-testid="referral-email" />
          </Field>
          <Button type="submit" disabled={!email || invite.isPending} data-testid="referral-send">{invite.isPending ? <Loader2 className="animate-spin" /> : <Send className="rtl:-scale-x-100" />}{t('referrals.send')}</Button>
        </form>
      </SettingsCard>

      <SettingsCard title={t('referrals.history')} actions={<DemoTag label={t('demo')} />} bodyClassName="px-0 md:px-0 pb-2 md:pb-2" testId="referral-table">
        {d.items.length === 0 ? <p className="px-4 pb-4 t-body text-text-muted md:px-6">{t('referrals.empty')}</p> : (
          <ul className="flex flex-col">
            {d.items.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-4 py-3 first:border-t-0 md:px-6" data-testid="referral-row">
                <span className="min-w-0 flex-1 truncate t-body text-text" dir="ltr">{r.email}</span>
                <Badge variant={r.status === 'paid' ? 'success' : r.status === 'joined' ? 'pro' : 'neutral'}>{t(`referrals.status.${r.status}`)}</Badge>
                <span className="w-28 t-caption text-text-muted max-sm:order-last max-sm:w-auto">{fmtDate(r.createdAt, locale)}</span>
                <span className="w-16 text-end">{r.creditsEarned ? <Credits value={`+${r.creditsEarned}`} className="text-success" /> : <span className="t-caption text-text-muted">—</span>}</span>
              </li>
            ))}
          </ul>
        )}
      </SettingsCard>
    </div>
  );
}
