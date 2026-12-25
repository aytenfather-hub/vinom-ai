'use client';
import * as React from 'react';
import { Cookie } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/controls';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { OPEN_EVENT, readConsent, saveConsent } from './consent-store';

export interface ConsentCopy {
  title: string; body: string; policy: string;
  accept: string; reject: string; manage: string;
  manageTitle: string; manageBody: string; save: string; alwaysOn: string; never: string;
  necessaryTitle: string; necessaryBody: string;
  preferencesTitle: string; preferencesBody: string;
  analyticsTitle: string; analyticsBody: string;
  advertisingTitle: string; advertisingBody: string;
}

/**
 * Cookie banner + «Manage choices». Accept all / Reject all are the same size and colour; nothing optional
 * is pre-ticked; nothing optional runs before a choice (analytics/advertising trackers exist only when their IDs are set,
 * see ad-tracking.tsx). The choice lasts 6 months.
 * The footer's «Cookie settings» reopens the manager at any time.
 */
export function ConsentBanner({ copy, policyHref, offersAdvertising = false }: { copy: ConsentCopy; policyHref: string; offersAdvertising?: boolean }) {
  // in the HTML from the start, so it paints with the page (not after the scripts load); a visitor who already
  // chose never sees it: <html data-consent> (set before the first paint) hides it, and it unmounts on hydration
  const [show, setShow] = React.useState(true);
  const [manage, setManage] = React.useState(false);
  const [analytics, setAnalytics] = React.useState(false);
  const [advertising, setAdvertising] = React.useState(false);

  React.useEffect(() => {
    if (readConsent()) setShow(false);
    const open = () => { const c = readConsent(); setAnalytics(c?.analytics ?? false); setAdvertising(c?.advertising ?? false); setManage(true); };
    window.addEventListener(OPEN_EVENT, open);
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, []);

  const choose = (a: boolean, d: boolean = a) => { saveConsent({ analytics: a, advertising: offersAdvertising && d }); setShow(false); setManage(false); };

  const choiceBtn = 'min-w-0 flex-1 sm:flex-none sm:min-w-[136px]';
  return (
    <>
      {show && !manage ? (
        <div
          role="region"
          aria-label={copy.title}
          data-testid="consent-banner"
          className="consent-banner fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-[720px] rounded-lg border border-line bg-surface-1/95 p-4 shadow-[var(--vn-shadow-pop)] backdrop-blur-md sm:inset-x-4 sm:bottom-4 sm:p-5 print:hidden"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-md bg-surface-2 text-ember-ink" aria-hidden><Cookie className="size-4" /></span>
            <div className="min-w-0">
              <p className="t-label text-text">{copy.title}</p>
              <p className="mt-1 t-body text-text-muted">
                {copy.body}{' '}
                <Link href={policyHref} className="font-semibold text-text underline underline-offset-4">{copy.policy}</Link>
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 sm:justify-end">
            <Button variant="link" size="md" onClick={() => { setAnalytics(false); setAdvertising(false); setManage(true); }} data-testid="consent-manage" className="order-3 w-full justify-center text-text underline sm:order-none sm:me-auto sm:w-auto">{copy.manage}</Button>
            <Button variant="secondary" size="md" onClick={() => choose(false)} data-testid="consent-reject" className={choiceBtn}>{copy.reject}</Button>
            <Button variant="secondary" size="md" onClick={() => choose(true)} data-testid="consent-accept" className={choiceBtn}>{copy.accept}</Button>
          </div>
        </div>
      ) : null}

      <Dialog open={manage} onOpenChange={(o) => { setManage(o); if (!o && !readConsent()) setShow(true); }}>
        <DialogContent size="md" data-testid="consent-manager">
          <DialogHeader>
            <DialogTitle>{copy.manageTitle}</DialogTitle>
            <DialogDescription>{copy.manageBody}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-3">
            <Row title={copy.necessaryTitle} body={copy.necessaryBody} state={copy.alwaysOn} />
            <Row title={copy.preferencesTitle} body={copy.preferencesBody} state={copy.alwaysOn} />
            <Row title={copy.analyticsTitle} body={copy.analyticsBody}>
              <Switch checked={analytics} onCheckedChange={setAnalytics} aria-label={copy.analyticsTitle} data-testid="consent-analytics" />
            </Row>
            {offersAdvertising ? (
              <Row title={copy.advertisingTitle} body={copy.advertisingBody}>
                <Switch checked={advertising} onCheckedChange={setAdvertising} aria-label={copy.advertisingTitle} data-testid="consent-advertising" />
              </Row>
            ) : (
              <Row title={copy.advertisingTitle} body={copy.advertisingBody} state={copy.never} />
            )}
            <Link href={policyHref} className="t-body font-semibold text-text underline underline-offset-4">{copy.policy}</Link>
          </DialogBody>
          <DialogFooter className="flex flex-wrap gap-2">
            <Button variant="secondary" size="md" onClick={() => choose(false)} className={choiceBtn}>{copy.reject}</Button>
            <Button variant="secondary" size="md" onClick={() => choose(true)} className={choiceBtn}>{copy.accept}</Button>
            <Button variant="bone" size="md" onClick={() => choose(analytics, advertising)} data-testid="consent-save" className={choiceBtn}>{copy.save}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Row({ title, body, state, children }: { title: string; body: string; state?: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-md border border-line bg-surface-2 p-3">
      <div className="min-w-0">
        <p className="t-label text-text">{title}</p>
        <p className="mt-0.5 t-caption text-text-muted">{body}</p>
      </div>
      {children ?? <span className="shrink-0 t-caption font-semibold text-text-muted">{state}</span>}
    </div>
  );
}
