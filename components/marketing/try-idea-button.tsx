'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Wand2 } from 'lucide-react';
import { useRouter } from '@/i18n/navigation';
import { savePending, studioHref, type PendingOpts } from '@/lib/pending-prompt';
import { cn } from '@/lib/utils';

/**
 * "Try the same idea" on a home example: opens the studio with that example's prompt, model and settings.
 * Saved first (lib/pending-prompt), so a visitor without an account gets it back right after signing up.
 */
export function TryIdeaButton({ kind, prompt, opts, className }: { kind: 'image' | 'video'; prompt: string; opts: PendingOpts; className?: string }) {
  const t = useTranslations('home.community');
  const router = useRouter();
  return (
    <button
      type="button"
      data-testid="try-idea"
      onClick={() => { savePending(kind, prompt, opts); router.push(studioHref({ kind, prompt, opts })); }}
      className={cn('pointer-events-auto inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-pill bg-text px-3 text-[12.5px] md:px-3.5 md:text-[13px] font-bold text-ink shadow-sm transition-transform hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none', className)}
    >
      <Wand2 className="size-4" aria-hidden />
      {t('tryIdea')}
    </button>
  );
}
