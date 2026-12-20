'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Flag, Loader2, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { RadioGroup, RadioItem } from '@/components/ui/controls';
import { Textarea } from '@/components/ui/input';
import { api, ApiClientError } from '@/lib/api/client';
import { useMe } from '@/lib/api/hooks';
import { COMPANY } from '@/config/company';
import { REPORT_REASONS, type ReportReason } from '@/lib/types';
import { cn } from '@/lib/utils';

type Target = { generationId: string; username?: never } | { username: string; generationId?: never };

/**
 * "Report" on content other people made (Terms 12.3, AUP 6): explore cards, the explore viewer and public profiles.
 * Hidden on your own items. Signed-out visitors get the abuse email instead of the form.
 * `ownerUsername` is the author of the item (or the profile); the server checks ownership again.
 */
export function ReportButton({ target, ownerUsername, variant = 'button', className }: {
  target: Target; ownerUsername: string; variant?: 'button' | 'icon' | 'overlay'; className?: string;
}) {
  const t = useTranslations('common.report');
  const { data: me, isLoading } = useMe();
  const [open, setOpen] = React.useState(false);
  if (isLoading) return null;
  if (me && me.profile.username.toLowerCase() === ownerUsername.toLowerCase()) return null; // never on your own work

  const trigger = variant === 'button' ? (
    <Button variant="ghost" onClick={() => setOpen(true)} className={className} data-testid="report-open"><Flag />{t('action')}</Button>
  ) : (
    <button
      type="button"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true); }}
      aria-label={t('action')}
      title={t('action')}
      className={cn(
        variant === 'overlay'
          ? 'grid size-8 place-items-center rounded-sm bg-scrim text-bone backdrop-blur-sm hover:bg-black/70'
          : 'grid size-10 place-items-center rounded-md border border-line text-text-muted hover:bg-surface-2 hover:text-text',
        className,
      )}
      data-testid="report-open"
    >
      <Flag className="size-4" />
    </button>
  );
  return (
    <>
      {trigger}
      <ReportDialog open={open} onOpenChange={setOpen} target={target} signedIn={!!me} />
    </>
  );
}

export function ReportDialog({ open, onOpenChange, target, signedIn }: { open: boolean; onOpenChange: (v: boolean) => void; target: Target; signedIn: boolean }) {
  const t = useTranslations('common.report');
  const [reason, setReason] = React.useState<ReportReason | ''>('');
  const [details, setDetails] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => { if (!open) { setReason(''); setDetails(''); setError(null); } }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason) { setError(t('pickReason')); return; }
    setBusy(true);
    setError(null);
    try {
      await api('/api/reports', { body: { ...target, reason, details: details.trim() || undefined } });
      toast.success(t('sent'), { description: t('sentBody') });
      onOpenChange(false);
    } catch (x) {
      const code = x instanceof ApiClientError ? x.code : '';
      setError(code === 'rate_limited' ? t('errors.rateLimited') : code === 'not_found' ? t('errors.notFound') : code === 'cannot_report_self' ? t('errors.self') : t('errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  const ref = target.generationId ? target.generationId : `@${target.username}`;
  const mail = `mailto:${COMPANY.email.abuse}?subject=${encodeURIComponent(t('emailSubject', { ref }))}`;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" data-testid="report-dialog">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{signedIn ? t('subtitle') : t('signedOut')}</DialogDescription>
        </DialogHeader>
        {!signedIn ? (
          <DialogBody>
            <a href={mail} className="flex items-center gap-3 rounded-md border border-line bg-surface-1 p-3 hover:bg-surface-2" data-testid="report-email">
              <Mail className="size-5 shrink-0 text-text-muted" aria-hidden />
              <span className="min-w-0">
                <span className="block t-label text-text">{t('emailUs')}</span>
                <span className="block truncate t-caption text-text-muted" dir="ltr">{COMPANY.email.abuse}</span>
              </span>
            </a>
            <p className="mt-3 t-caption text-text-muted">{t('emergency')}</p>
          </DialogBody>
        ) : (
          <form onSubmit={submit} noValidate>
            <DialogBody className="flex flex-col gap-4">
              <fieldset>
                <legend className="mb-2 t-label text-text">{t('reasonLabel')}</legend>
                <RadioGroup value={reason} onValueChange={(v) => { setReason(v as ReportReason); setError(null); }} className="flex flex-col gap-1" aria-label={t('reasonLabel')}>
                  {REPORT_REASONS.map((r) => (
                    <label key={r} htmlFor={`report-${r}`} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-surface-2">
                      <RadioItem id={`report-${r}`} value={r} data-testid={`report-reason-${r}`} />
                      <span className="t-body text-text">{t(`reasons.${r}`)}</span>
                    </label>
                  ))}
                </RadioGroup>
              </fieldset>
              <div>
                <label htmlFor="report-details" className="mb-1.5 block t-label text-text">{t('detailsLabel')}</label>
                <Textarea id="report-details" value={details} onChange={(e) => setDetails(e.target.value.slice(0, 1000))} maxLength={1000} rows={3} placeholder={t('detailsPlaceholder')} data-testid="report-details" />
                <p className="mt-1 text-end t-caption text-text-muted" dir="ltr">{details.length}/1000</p>
              </div>
              {error ? <p role="alert" className="t-caption text-danger">{error}</p> : null}
              <p className="t-caption text-text-muted">{t('emergency')}</p>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
              <Button type="submit" variant="danger" disabled={busy} data-testid="report-submit">{busy ? <Loader2 className="animate-spin" /> : <Flag />}{t('submit')}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
