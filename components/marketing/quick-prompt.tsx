'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight, Image as ImageIcon, Video } from 'lucide-react';
import { useRouter } from '@/i18n/navigation';
import { PillTabs } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { savePending, studioHref } from '@/lib/pending-prompt';

type Kind = 'image' | 'video';

/**
 * Hero quick prompt: Image / Video tabs → opens the matching studio with the prompt prefilled. Works before
 * signup: the idea is saved in this browser, a visitor without an account is sent to sign up (proxy.ts,
 * `from=home`) and comes back to the same studio with the same text (PendingPromptRestore).
 */
export function QuickPrompt({ className }: { className?: string }) {
  const t = useTranslations('home.prompt');
  const router = useRouter();
  const [kind, setKind] = React.useState<Kind>('image');
  const [prompt, setPrompt] = React.useState('');
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const ideas = t.raw(`ideas.${kind}`) as string[];

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = prompt.trim();
    if (!q) { ref.current?.focus(); return; }
    savePending(kind, q);
    router.push(studioHref({ kind, prompt: q }));
  };

  return (
    <form
      onSubmit={submit}
      className={cn('w-full max-w-2xl rounded-lg vn-glass-hero border border-line bg-[color-mix(in_oklab,var(--surface-1)_82%,transparent)] p-2 text-start shadow-pop backdrop-blur-md', className)}
      data-testid="hero-prompt"
    >
      <div className="flex items-center justify-between gap-2 p-1">
        <PillTabs
          value={kind}
          onChange={setKind}
          layoutId="hero-kind"
          className="w-auto"
          items={[
            { value: 'image', label: <span data-testid="hero-tab-image">{t('image')}</span>, icon: <ImageIcon /> },
            { value: 'video', label: <span data-testid="hero-tab-video">{t('video')}</span>, icon: <Video /> },
          ]}
        />
        <span className="hidden t-caption text-text-muted sm:block">{t('hint', { studio: t(kind === 'image' ? 'studioImage' : 'studioVideo') })}</span>
      </div>
      <label htmlFor="hero-prompt-input" className="sr-only">{t('label')}</label>
      <textarea
        id="hero-prompt-input"
        ref={ref}
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
        }}
        rows={3}
        maxLength={2000}
        placeholder={kind === 'image' ? t('placeholderImage') : t('placeholderVideo')}
        className="block w-full resize-none bg-transparent px-3 py-2 t-body-l text-text placeholder:text-text-muted/80 focus:outline-none"
        data-testid="hero-prompt-input"
      />
      <div className="flex items-center gap-2 p-1">
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pe-6 [mask-image:linear-gradient(90deg,var(--ink)_85%,transparent)] rtl:[mask-image:linear-gradient(270deg,var(--ink)_85%,transparent)]">
          <span className="shrink-0 t-caption text-text-muted">{t('try')}</span>
          {ideas.map((idea) => (
            <button
              key={idea}
              type="button"
              onClick={() => { setPrompt(idea); ref.current?.focus(); }}
              className="h-8 shrink-0 rounded-sm bg-surface-2 px-2.5 t-caption text-text-muted transition-colors hover:bg-surface-3 hover:text-text"
            >
              {idea}
            </button>
          ))}
        </div>
        <Button type="submit" variant="primary" size="md" className="shrink-0" data-testid="hero-prompt-submit">
          {t('submit')}
          <ArrowRight className="rtl:-scale-x-100" />
        </Button>
      </div>
    </form>
  );
}
