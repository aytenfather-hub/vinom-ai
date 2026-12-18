'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/** Small copy-to-clipboard button with a toast. */
export function CopyButton({ text, label, className, toastText }: { text: string; label?: string; className?: string; toastText?: string }) {
  const tc = useTranslations('common');
  const [done, setDone] = React.useState(false);
  const onClick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      toast.success(toastText ?? tc('copied'));
      setTimeout(() => setDone(false), 1600);
    } catch {
      toast.error(tc('errorGeneric'));
    }
  };
  return (
    <button type="button" onClick={onClick} className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-2.5 t-label text-text-muted transition-colors hover:bg-surface-3 hover:text-text', className)} aria-label={label ?? tc('copy')}>
      {done ? <Check className="size-4" /> : <Copy className="size-4" />}
      <span>{done ? tc('copied') : (label ?? tc('copy'))}</span>
    </button>
  );
}
