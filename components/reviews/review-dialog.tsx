'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Star } from 'lucide-react';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/controls';
import { Field, Input, Textarea } from '@/components/ui/input';
import { useMe } from '@/lib/api/hooks';
import { api, ApiClientError } from '@/lib/api/client';
import { firstName, REVIEW_MAX_TEXT, REVIEW_MIN_TEXT } from '@/config/reviews';
import { cn } from '@/lib/utils';

export type ReviewSource = 'prompt' | 'section' | 'account';

/**
 * The review form: 1–5 stars, an optional text, first name + job, and the publish consent (required).
 * The server decides the reward; this form only says it is on offer when the server said so (rewardOpen).
 */
export default function ReviewDialog({ open, onOpenChange, source, rewardOpen, rewardAmount, onDone, returnFocus }: {
  open: boolean; onOpenChange: (o: boolean) => void; source: ReviewSource; rewardOpen: boolean; rewardAmount: number; onDone?: () => void;
  /** where keyboard focus goes when the form closes (the button that opened it) */
  returnFocus?: React.RefObject<HTMLElement | null>;
}) {
  const t = useTranslations('reviews.dialog');
  const locale = useLocale() as 'ar' | 'en';
  const qc = useQueryClient();
  const { data: me } = useMe();
  const [stars, setStars] = React.useState(0);
  const [hover, setHover] = React.useState(0);
  const [text, setText] = React.useState('');
  const [name, setName] = React.useState('');
  const [role, setRole] = React.useState('');
  const [consent, setConsent] = React.useState(false);
  const [tried, setTried] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open && !name && me?.profile?.displayName) setName(firstName(me.profile.displayName));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, me?.profile?.displayName]);

  const nameOk = firstName(name).length > 0;
  const valid = stars >= 1 && nameOk && consent;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    setError(null);
    if (!valid || busy) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { setError(t('offline')); return; }
    setBusy(true);
    try {
      const r = await api<{ ok: true; rewarded: number }>('/api/reviews', { body: { stars, text: text.trim(), name: firstName(name), role: role.trim(), consent: true, locale, source } });
      toast.success(r.rewarded > 0 ? t('thanksReward', { n: r.rewarded }) : t('thanks'));
      void qc.invalidateQueries({ queryKey: ['reviews'] });
      if (r.rewarded > 0) { void qc.invalidateQueries({ queryKey: ['me'] }); void qc.invalidateQueries({ queryKey: ['ledger'] }); }
      onOpenChange(false);
      onDone?.();
    } catch (err) {
      const code = err instanceof ApiClientError ? err.code : '';
      if (code === 'already_reviewed') {
        toast.success(t('already'));
        void qc.invalidateQueries({ queryKey: ['reviews'] });
        onOpenChange(false);
        onDone?.();
      } else setError(code === 'rate_limited' ? t('rateLimited') : code === 'consent_required' ? t('consentMissing') : t('error'));
    } finally {
      setBusy(false);
    }
  };

  const shown = hover || stars;
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!busy) onOpenChange(o); }}>
      <DialogContent size="md" data-testid="review-dialog" onCloseAutoFocus={(e) => { const el = returnFocus?.current; if (el?.isConnected) { e.preventDefault(); el.focus(); } }}>
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{t('title')}</DialogTitle>
            <DialogDescription>{rewardOpen ? t('bodyReward', { n: rewardAmount }) : t('body')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <fieldset className="flex flex-col gap-1.5">
              <legend className="t-label text-text-muted">{t('rating')}</legend>
              <div role="radiogroup" aria-label={t('rating')} className="flex gap-1" onMouseLeave={() => setHover(0)}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={stars === n}
                    aria-label={t('star', { n })}
                    tabIndex={stars === n || (stars === 0 && n === 1) ? 0 : -1}
                    data-testid={`review-star-${n}`}
                    onClick={() => setStars(n)}
                    onMouseEnter={() => setHover(n)}
                    onKeyDown={(e) => {
                      // the stars follow the page direction (Arabic: the first star is on the right), so do the arrow keys
                      const fwd = locale === 'ar' ? 'ArrowLeft' : 'ArrowRight';
                      const back = locale === 'ar' ? 'ArrowRight' : 'ArrowLeft';
                      const next = e.key === fwd || e.key === 'ArrowUp' ? Math.min(5, n + 1) : e.key === back || e.key === 'ArrowDown' ? Math.max(1, n - 1) : e.key === 'Home' ? 1 : e.key === 'End' ? 5 : 0;
                      if (!next) return;
                      e.preventDefault();
                      setStars(next);
                      (e.currentTarget.parentElement?.children[next - 1] as HTMLElement | undefined)?.focus();
                    }}
                    className="grid size-11 place-items-center rounded-md hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ultra"
                  >
                    <Star className={cn('size-7 transition-colors motion-reduce:transition-none', n <= shown ? 'fill-ember text-ember' : 'text-text-muted')} aria-hidden />
                  </button>
                ))}
              </div>
              {tried && stars < 1 ? <p className="t-caption text-danger" role="alert">{t('needStars')}</p> : null}
            </fieldset>

            <Field
              label={t('text')}
              htmlFor="review-text"
              hint={
                <span className="flex justify-between gap-3">
                  <span>{rewardOpen ? t('textHintReward', { min: REVIEW_MIN_TEXT }) : null}</span>
                  <span dir="ltr" className="shrink-0 tabular-nums">{t('textCount', { n: text.length, max: REVIEW_MAX_TEXT })}</span>
                </span>
              }
            >
              <Textarea id="review-text" rows={4} dir="auto" maxLength={REVIEW_MAX_TEXT} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('textPlaceholder')} data-testid="review-text" />
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('name')} htmlFor="review-name" error={tried && !nameOk ? t('nameMissing') : undefined}>
                <Input id="review-name" dir="auto" maxLength={40} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={tried && !nameOk} data-testid="review-name" />
              </Field>
              <Field label={t('role')} htmlFor="review-role">
                <Input id="review-role" dir="auto" maxLength={60} autoComplete="organization-title" value={role} onChange={(e) => setRole(e.target.value)} placeholder={t('rolePlaceholder')} data-testid="review-role" />
              </Field>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="review-consent" className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-line bg-surface-2 p-3">
                <Checkbox id="review-consent" checked={consent} onCheckedChange={(v) => setConsent(v === true)} aria-invalid={tried && !consent} className="mt-0.5" data-testid="review-consent" />
                <span className="flex flex-col gap-0.5">
                  <span className="t-body text-text">{t('consent')}</span>
                  <span className="t-caption text-text-muted">{t('consentNote')}</span>
                </span>
              </label>
              {tried && !consent ? <p className="t-caption text-danger" role="alert">{t('consentMissing')}</p> : null}
            </div>
            {error ? <p className="t-body text-danger" role="alert" data-testid="review-error">{error}</p> : null}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" size="lg" onClick={() => onOpenChange(false)} disabled={busy}>{t('later')}</Button>
            <Button type="submit" variant="primary" size="lg" disabled={busy} aria-disabled={!valid} data-testid="review-submit">{busy ? t('sending') : t('submit')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
