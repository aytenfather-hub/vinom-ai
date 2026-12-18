'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';

/** "Was this helpful?" — remembers the vote per article in this browser (mock analytics). */
export function HelpfulVote({ slug }: { slug: string }) {
  const t = useTranslations('help.article');
  const key = `vinom_help_vote:${slug}`;
  const [vote, setVote] = React.useState<null | 'yes' | 'no'>(null);
  React.useEffect(() => {
    const v = window.localStorage.getItem(key);
    if (v === 'yes' || v === 'no') setVote(v);
  }, [key]);
  const cast = (v: 'yes' | 'no') => {
    setVote(v);
    try { window.localStorage.setItem(key, v); } catch {}
    if (v === 'yes') toast.success(t('thanksYes'));
    else toast(t('thanksNo'));
  };
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface-1 p-5" aria-labelledby="helpful-h" data-testid="helpful-vote">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="helpful-h" className="t-label text-text">{t('helpful')}</h2>
        <div className="flex gap-2" role="group" aria-labelledby="helpful-h">
          <Button variant="secondary" size="md" aria-pressed={vote === 'yes'} onClick={() => cast('yes')} data-testid="helpful-yes" className="aria-pressed:border-text aria-pressed:bg-surface-3">
            <ThumbsUp />{t('yes')}
          </Button>
          <Button variant="secondary" size="md" aria-pressed={vote === 'no'} onClick={() => cast('no')} data-testid="helpful-no" className="aria-pressed:border-text aria-pressed:bg-surface-3">
            <ThumbsDown />{t('no')}
          </Button>
        </div>
      </div>
      {vote === 'no' ? (
        <p className="t-body text-text-muted" aria-live="polite">
          {t('sorry')} <Link href="/contact" className="font-semibold text-text underline underline-offset-4">{t('contactUs')}</Link>
        </p>
      ) : null}
    </section>
  );
}
