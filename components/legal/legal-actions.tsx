'use client';
import * as React from 'react';
import { Printer } from 'lucide-react';
import { toast } from 'sonner';

/** The clause number is its own link: click copies the URL to that clause. */
export function ClauseLink({ id, num, label }: { id: string; num: string; label: string }) {
  const copy = (e: React.MouseEvent) => {
    const url = `${location.origin}${location.pathname}#${id}`;
    if (navigator.clipboard) {
      e.preventDefault();
      history.replaceState(null, '', `#${id}`);
      navigator.clipboard.writeText(url).then(() => toast.success(label), () => {});
    }
  };
  return (
    <a href={`#${id}`} onClick={copy} title={label} aria-label={`${num} — ${label}`} className="me-2 font-mono text-[0.9em] font-semibold text-text no-underline hover:text-ember-ink" dir="ltr">
      {num}
    </a>
  );
}

export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 font-semibold text-text underline underline-offset-4 print:hidden">
      <Printer className="size-4" aria-hidden />{label}
    </button>
  );
}
