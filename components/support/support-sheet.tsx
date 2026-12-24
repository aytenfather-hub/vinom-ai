'use client';
import * as React from 'react';
import { BookOpen, ChevronLeft, MessageCircle, Sparkles } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AskBox } from './ask-box';
import type { SupportCopy } from './support-launcher';

/** The support panel: ask the assistant, or go to the help centre or the team. Loaded on first use. */
export default function SupportSheet({ copy, open, onOpenChange }: { copy: SupportCopy; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [askOff, setAskOff] = React.useState(false);
  const close = () => onOpenChange(false);
  const link = (href: string, Icon: typeof BookOpen, title: string, body: string, testid: string) => (
    <Link href={href} onClick={close} data-testid={testid} className="group flex min-h-14 items-center gap-3 rounded-md border border-line bg-surface-1 px-4 py-3 hover:bg-surface-2">
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-2"><Icon className="size-4 text-text" aria-hidden /></span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="t-label text-text">{title}</span>
        <span className="t-caption text-text-muted">{body}</span>
      </span>
      <ChevronLeft className="size-4 text-text-muted ltr:-scale-x-100" aria-hidden />
    </Link>
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md" data-testid="support-sheet">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.body}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          {copy.ask && !askOff ? (
            <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface-1 p-4">
              <span className="inline-flex items-center gap-2 t-label text-text"><Sparkles className="size-4 text-ember-ink" aria-hidden />{copy.askTitle}</span>
              <AskBox copy={copy.ask} compact idPrefix="support-sheet" onUnavailable={() => setAskOff(true)} onNavigate={close} />
            </div>
          ) : null}
          <div className="flex flex-col gap-2">
            {link('/help', BookOpen, copy.helpTitle, copy.helpBody, 'support-sheet-help')}
            {link('/contact?topic=support', MessageCircle, copy.contactTitle, copy.contactBody, 'support-sheet-contact')}
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
