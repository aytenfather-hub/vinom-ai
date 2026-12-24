'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'motion/react';
import { Sparkles, AtSign, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { ApiClientError } from '@/lib/api/client';
import { useEnhancePrompt, type EnhanceKind } from '@/lib/api/hooks';
import { cn } from '@/lib/utils';
import { useAppealAction } from '@/components/feedback/appeal-action';

export interface MentionItem { handle: string; label: string; thumb?: string; kind?: 'character' | 'element' | 'asset' }

/**
 * Prompt box: autosize textarea, character counter, ✨ Enhance (mock now, Claude in Phase 5),
 * and @ mentions (characters / elements / assets) with a keyboard-navigable popover.
 */
export function PromptBox({
  value, onChange, kind = 'image', placeholder, maxLength = 2000, mentions = [], minRows = 4, autoFocus, toolbar, className, id = 'prompt', ariaLabel, mentionsAbove = false,
  seconds, onSuggestMusic,
}: {
  value: string; onChange: (v: string) => void; kind?: EnhanceKind; placeholder?: string; maxLength?: number; mentions?: MentionItem[];
  /** sound effects: the length chosen on the slider (the enhancer keeps to it) */
  seconds?: number;
  /** sound effects: the idea is really music — offer the music tab with this */
  onSuggestMusic?: () => void;
  minRows?: number; autoFocus?: boolean; toolbar?: React.ReactNode; className?: string; id?: string; ariaLabel?: string;
  /** open the @-mention list above the box (e.g. when the box sits at the bottom of the screen) */
  mentionsAbove?: boolean;
}) {
  const t = useTranslations('studio');
  const appeal = useAppealAction();
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const enhance = useEnhancePrompt();
  const [mq, setMq] = React.useState<string | null>(null);
  const [mi, setMi] = React.useState(0);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(320, el.scrollHeight)}px`;
  }, [value]);

  const filtered = mq === null ? [] : mentions.filter((m) => m.handle.toLowerCase().startsWith(mq.toLowerCase()) || m.label.toLowerCase().includes(mq.toLowerCase())).slice(0, 6);

  const onInput = (v: string) => {
    onChange(v.slice(0, maxLength));
    const el = ref.current;
    if (!el || !mentions.length) return;
    const caret = el.selectionStart ?? v.length;
    const before = v.slice(0, caret);
    const m = before.match(/(^|\s)@([\w.\u0600-\u06FF-]*)$/);
    setMq(m ? m[2] : null);
    setMi(0);
  };

  const insertMention = (item: MentionItem) => {
    const el = ref.current;
    if (!el) return;
    const caret = el.selectionStart ?? value.length;
    const before = value.slice(0, caret).replace(/@([\w.\u0600-\u06FF-]*)$/, `@${item.handle} `);
    const next = before + value.slice(caret);
    onChange(next);
    setMq(null);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(before.length, before.length); });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!filtered.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setMi((i) => (i + 1) % filtered.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setMi((i) => (i - 1 + filtered.length) % filtered.length); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); insertMention(filtered[mi]); }
    else if (e.key === 'Escape') setMq(null);
  };

  const doEnhance = async () => {
    try {
      const next = await enhance.mutateAsync({ prompt: value, kind, ...(seconds ? { seconds } : {}) });
      onChange(next.prompt.slice(0, maxLength));
      if (next.suggest === 'music' && onSuggestMusic) toast.message(t('enhanceMusicHint'), { action: { label: t('enhanceOpenMusic'), onClick: onSuggestMusic }, duration: 10_000 });
      else toast.success(t('enhanced'));
    } catch (e) {
      const code = e instanceof ApiClientError ? e.code : '';
      if (code === 'enhance_limit') toast.warning(t('enhanceLimit'));
      else if (code === 'prompt_blocked') toast.error(t('toast.blocked'), { action: appeal(e, 'prompt') });
      else if (code === 'coming_soon') toast.message(t('toast.codes.coming_soon'));
      else toast.error(t('enhanceUnavailable'));
    }
  };

  return (
    <div className={cn('relative rounded-md border border-line bg-surface-2 focus-within:border-ultra focus-within:ring-2 focus-within:ring-ultra-soft', className)}>
      <textarea
        ref={ref}
        id={id}
        aria-label={ariaLabel ?? t('prompt')}
        value={value}
        autoFocus={autoFocus}
        rows={minRows}
        onChange={(e) => onInput(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => setTimeout(() => setMq(null), 150)}
        placeholder={placeholder ?? t('promptPlaceholder')}
        className="block w-full resize-none bg-transparent px-3.5 pb-12 pt-3 t-body text-text outline-none placeholder:text-text-muted/70"
        data-testid="prompt-input"
      />
      <div className="absolute inset-x-2 bottom-2 flex items-center gap-1.5">
        <button type="button" onClick={doEnhance} disabled={enhance.isPending || !value.trim()} className="inline-flex h-8 items-center gap-1.5 rounded-sm bg-surface-3 px-2.5 t-label text-text hover:brightness-110 disabled:opacity-50" data-testid="enhance-btn">
          {enhance.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5 text-ember-ink" />}
          {t('enhance')}
        </button>
        {mentions.length > 0 && (
          <button type="button" onClick={() => { onChange(value + (value.endsWith(' ') || !value ? '@' : ' @')); setMq(''); ref.current?.focus(); }} className="inline-flex h-8 items-center gap-1 rounded-sm px-2 t-label text-text-muted hover:bg-surface-3 hover:text-text" aria-label={t('mention')}>
            <AtSign className="size-3.5" />
          </button>
        )}
        {toolbar}
        {value && (
          <button type="button" onClick={() => onChange('')} className="ms-auto grid size-8 place-items-center rounded-sm text-text-muted hover:bg-surface-3 hover:text-text" aria-label={t('clearPrompt')}>
            <X className="size-3.5" />
          </button>
        )}
        <span className={cn('t-caption tabular-nums text-text-muted', !value && 'ms-auto')} dir="ltr">{value.length}/{maxLength}</span>
      </div>
      <AnimatePresence>
        {filtered.length > 0 && (
          <motion.ul initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} role="listbox" className={cn('absolute inset-x-2 z-30 overflow-hidden', mentionsAbove ? 'bottom-full mb-1' : 'top-full mt-1', 'rounded-md border border-line bg-surface-3 p-1 shadow-pop')}>
            {filtered.map((m, i) => (
              <li key={m.handle} role="option" aria-selected={i === mi}>
                <button type="button" onMouseDown={(e) => { e.preventDefault(); insertMention(m); }} className={cn('flex h-10 w-full items-center gap-2.5 rounded-sm px-2 text-start t-label', i === mi && 'bg-surface-2')}>
                  {m.thumb ? <img src={m.thumb} alt="" className="size-7 rounded-sm object-cover" /> : <AtSign className="size-4 text-text-muted" />}
                  <span className="text-text">@{m.handle}</span>
                  <span className="truncate t-caption text-text-muted">{m.label}</span>
                  {m.kind ? <span className="ms-auto t-caption text-text-muted">{t(`mentionKind.${m.kind}`)}</span> : null}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
