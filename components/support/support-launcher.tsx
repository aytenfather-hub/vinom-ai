'use client';
import * as React from 'react';
import { usePathname } from 'next/navigation';
import { LifeBuoy } from 'lucide-react';
import { readConsent } from '@/components/consent/consent-store';
import type { AskCopy } from './ask-box';

export interface SupportCopy {
  button: string; title: string; body: string; askTitle: string; helpTitle: string; helpBody: string; contactTitle: string; contactBody: string;
  ask: AskCopy | null; // null: the assistant is off, the panel offers the help centre and the team only
}

// the panel (dialog, assistant, links) downloads only when the button is first used: the button itself stays tiny
const SupportSheet = React.lazy(() => import('./support-sheet'));

/** pages that already are the help (or print-only legal text): no floating button there */
const HIDDEN = /^\/(?:ar|en)?\/?(?:help|contact|legal)(?:\/|$)/;

/**
 * Floating «Help» button, bottom corner of every public page: the support assistant, the help centre and the team
 * one tap away. It waits for the cookie choice (never covers the banner) and keeps clear of the iPhone home bar.
 */
export function SupportLauncher({ copy }: { copy: SupportCopy }) {
  const pathname = usePathname() ?? '/';
  const [ready, setReady] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [wanted, setWanted] = React.useState(false);
  const btn = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    const check = () => setReady(readConsent() !== null);
    check();
    window.addEventListener('vinom:consent', check);
    return () => window.removeEventListener('vinom:consent', check);
  }, []);

  if (!ready || HIDDEN.test(pathname)) return null;
  return (
    <>
      <button
        ref={btn}
        type="button"
        onClick={() => { setWanted(true); setOpen(true); }}
        onPointerEnter={() => setWanted(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="support-launcher"
        className="support-launcher fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] end-4 z-40 inline-flex h-12 items-center gap-2 rounded-full border border-line bg-surface-1/90 px-4 text-text shadow-[var(--vn-shadow-pop)] backdrop-blur-md transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember md:bottom-6 md:end-6 print:hidden"
      >
        <LifeBuoy className="size-5 text-ember-ink" aria-hidden />
        <span className="t-label">{copy.button}</span>
      </button>
      {wanted ? (
        <React.Suspense fallback={null}>
          <SupportSheet copy={copy} open={open} onOpenChange={(o) => { setOpen(o); if (!o) requestAnimationFrame(() => btn.current?.focus()); }} />
        </React.Suspense>
      ) : null}
    </>
  );
}
