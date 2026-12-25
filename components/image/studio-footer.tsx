'use client';
import * as React from 'react';
import { GenerateButton } from '@/components/studio/generate-button';
import { PromptBox, type MentionItem } from '@/components/studio/prompt-box';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';
import { Blocks } from 'lucide-react';
import { useFeature } from '@/lib/api/catalog';
import { PromptBuilder } from '@/components/studio/prompt-builder';

type ButtonProps = React.ComponentProps<typeof GenerateButton>;

/**
 * Footer used by the image + video studios.
 * Desktop panel / bottom sheet: just the Generate button (the full prompt lives in the panel).
 * Mobile bottom bar: a compact prompt above Generate, so prompt + generate stay reachable without opening the sheet.
 * (The compact prompt is hidden inside the vaul drawer, where the panel prompt is already visible.)
 */
export function StudioFooter({ buttonProps, prompt, onPrompt, kind = 'image', mentions, placeholder, label, testId, builder = true }: {
  buttonProps: ButtonProps;
  prompt?: string;
  onPrompt?: (v: string) => void;
  kind?: 'image' | 'video';
  mentions?: MentionItem[];
  placeholder?: string;
  label?: string;
  testId?: string;
  /** mobile: a «Build your prompt» button that opens the prompt builder above the compact prompt */
  builder?: boolean;
}) {
  const uid = React.useId();
  const tb = useTranslations('studio.builder');
  const builderOn = useFeature('studio.prompt_builder') && builder;
  const [build, setBuild] = React.useState(false);
  return (
    <div className="flex flex-col gap-2">
      {onPrompt ? (
        <div className={cn('flex flex-col gap-2 lg:hidden', '[[data-vaul-drawer]_&]:hidden')}>
          {builderOn && build ? <PromptBuilder kind={kind} value={prompt ?? ''} onChange={onPrompt} /> : null}
          <PromptBox
            id={`prompt-m-${kind}${uid.replace(/:/g, '')}`}
            value={prompt ?? ''}
            onChange={onPrompt}
            kind={kind}
            minRows={1}
            mentions={mentions}
            mentionsAbove
            placeholder={placeholder}
            className="[&_textarea]:max-h-28"
            toolbar={builderOn ? (
              <button type="button" aria-expanded={build} onClick={() => setBuild((b) => !b)} className={cn('inline-flex h-8 items-center gap-1 rounded-sm px-2 t-label', build ? 'bg-surface-3 text-text' : 'text-text-muted hover:bg-surface-3 hover:text-text')} data-testid="builder-toggle">
                <Blocks className="size-3.5" aria-hidden />{tb('open')}
              </button>
            ) : null}
          />
        </div>
      ) : null}
      <GenerateButton {...buttonProps} label={label} testId={testId} />
    </div>
  );
}
