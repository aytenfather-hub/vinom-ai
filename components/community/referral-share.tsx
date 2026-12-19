'use client';
import { pathPrefix } from '@/i18n/routing';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Check, Copy, Mail, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/card';
import { XIcon } from '@/components/ui/icon';
import { Credits } from '@/components/ui/spark';
import { useMe } from '@/lib/api/hooks';
import { Link } from '@/i18n/navigation';
import { REFERRAL } from './referral';

/** The user's personal invite link (code = username) or a sign-up CTA for visitors. */
export function ReferralShare() {
  const t = useTranslations('content.referral');
  const tc = useTranslations('common');
  const locale = useLocale();
  const { data: me, isLoading } = useMe();
  const [origin, setOrigin] = React.useState('https://vinomai.com');
  const [copied, setCopied] = React.useState(false);
  const [canShare, setCanShare] = React.useState(false);
  React.useEffect(() => {
    setOrigin(window.location.origin);
    setCanShare(typeof navigator.share === 'function');
  }, []);

  if (isLoading) return <Skeleton className="h-44 w-full rounded-lg" />;

  if (!me) {
    return (
      <div className="flex flex-col gap-4 rounded-lg border border-line bg-surface-1 p-6" data-testid="referral-signed-out">
        <p className="text-[18px] font-semibold text-text">{t('signedOutTitle')}</p>
        <p className="t-body text-text-muted">{t('signedOutBody', { n: REFERRAL.friendBonus })}</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="primary" size="lg"><Link href="/signup?next=/referral" data-testid="referral-signup">{t('signUp')}</Link></Button>
          <Button asChild variant="secondary" size="lg"><Link href="/login?next=/referral">{t('logIn')}</Link></Button>
        </div>
      </div>
    );
  }

  const code = me.profile.username;
  const link = `${origin}${pathPrefix(locale)}/signup?ref=${encodeURIComponent(code)}`;
  const message = t('shareMessage', { n: REFERRAL.friendBonus });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success(t('copied'));
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error(tc('errorGeneric'));
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: 'VINOM AI', text: message, url: link });
    } catch {
      /* user cancelled */
    }
  };

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-line bg-surface-1 p-5 md:p-6" data-testid="referral-share">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="t-label text-text-muted">{t('yourLink')}</p>
        <p className="t-caption text-text-muted">{t('yourCode')} <span className="font-mono text-text" dir="ltr">{code}</span></p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input readOnly value={link} dir="ltr" aria-label={t('yourLink')} onFocus={(e) => e.currentTarget.select()} className="h-12 min-w-0 flex-1 rounded-md border border-line bg-surface-2 px-3.5 font-mono text-[13px] text-text outline-none focus:border-ultra" data-testid="referral-link" />
        <Button variant="secondary" size="lg" onClick={copy} data-testid="referral-copy">{copied ? <Check /> : <Copy />}{copied ? tc('copied') : t('copy')}</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {canShare ? <Button variant="outline" onClick={share}><Share2 />{tc('share')}</Button> : null}
        <Button asChild variant="outline"><a href={`https://wa.me/?text=${encodeURIComponent(`${message} ${link}`)}`} target="_blank" rel="noopener noreferrer">{t('whatsapp')}</a></Button>
        <Button asChild variant="outline"><a href={`https://x.com/intent/post?text=${encodeURIComponent(message)}&url=${encodeURIComponent(link)}`} target="_blank" rel="noopener noreferrer"><XIcon className="size-4" />{t('x')}</a></Button>
        <Button asChild variant="outline"><a href={`mailto:?subject=${encodeURIComponent('VINOM AI')}&body=${encodeURIComponent(`${message}\n${link}`)}`}><Mail />{t('email')}</a></Button>
      </div>
      <p className="flex flex-wrap items-center gap-1.5 t-caption text-text-muted">
        {t('track')} <Link href="/app/settings/referrals" className="text-text underline underline-offset-4">{t('trackLink')}</Link>
        <span aria-hidden>·</span>
        {t('balance')} <Credits value={me.wallet.balance} className="text-text" />
      </p>
    </div>
  );
}
