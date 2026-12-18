'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/utils';

export type CodeSample = { lang: string; label: string; code: string };

/** Code samples with language tabs + copy button. Always LTR (code is never mirrored). */
export function CodeBlock({ samples, title, className }: { samples: CodeSample[]; title?: string; className?: string }) {
  const t = useTranslations('marketing.developers');
  const [active, setActive] = React.useState(0);
  const [copied, setCopied] = React.useState(false);
  const id = React.useId();
  const cur = samples[active] ?? samples[0];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cur.code);
      setCopied(true);
      toast.success(t('copied'));
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error(t('copyFailed'));
    }
  };
  return (
    <div className={cn('overflow-hidden rounded-md border border-line bg-surface-1', className)} dir="ltr">
      <div className="flex items-center gap-1 border-b border-line bg-surface-2 px-2">
        {title ? <span className="me-2 hidden px-1 font-mono text-[11px] text-text-muted sm:inline">{title}</span> : null}
        {samples.length > 1 ? (
          <div role="tablist" aria-label={t('language')} className="no-scrollbar flex min-w-0 flex-1 overflow-x-auto">
            {samples.map((s, i) => (
              <button
                key={s.label}
                type="button"
                role="tab"
                id={`${id}-tab-${i}`}
                aria-selected={i === active}
                aria-controls={`${id}-panel`}
                onClick={() => setActive(i)}
                className={cn('relative h-10 shrink-0 px-3 font-mono text-[12px] transition-colors', i === active ? 'text-text' : 'text-text-muted hover:text-text')}
              >
                {s.label}
                {i === active ? <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-ember" /> : null}
              </button>
            ))}
          </div>
        ) : <span className="h-10 flex-1" />}
        <button type="button" onClick={copy} className="ms-auto inline-flex h-8 shrink-0 items-center gap-1.5 rounded-sm px-2 t-caption text-text-muted hover:bg-surface-3 hover:text-text" aria-label={t('copyCode', { lang: cur.label })} data-testid="code-copy">
          {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
          <span className="max-sm:sr-only">{copied ? t('copiedShort') : t('copy')}</span>
        </button>
      </div>
      <pre id={`${id}-panel`} role={samples.length > 1 ? 'tabpanel' : undefined} aria-labelledby={samples.length > 1 ? `${id}-tab-${active}` : undefined} tabIndex={0} className="max-h-[420px] overflow-auto p-4 font-mono text-[12.5px] leading-relaxed text-text outline-none focus-visible:ring-2 focus-visible:ring-ultra">
        <code>{cur.code}</code>
      </pre>
    </div>
  );
}
