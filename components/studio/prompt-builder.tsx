'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Camera, Check, Clapperboard, MapPin, Sun, User } from 'lucide-react';
import { useFeature } from '@/lib/api/catalog';
import { hasPhrase, togglePhrase } from '@/lib/prompt-builder';
import { cn } from '@/lib/utils';

type Kind = 'image' | 'video';
const GROUPS: Record<Kind, { key: string; icon: React.ElementType }[]> = {
  video: [{ key: 'subject', icon: User }, { key: 'motion', icon: Clapperboard }, { key: 'place', icon: MapPin }, { key: 'camera', icon: Camera }],
  image: [{ key: 'subject', icon: User }, { key: 'place', icon: MapPin }, { key: 'light', icon: Sun }, { key: 'camera', icon: Camera }],
};

/**
 * Beginner prompt builder under the studio prompt box: pick a group (who / how it moves / where / camera), tap
 * ideas and they are written into the prompt, which stays editable; a second tap takes them out. Switch:
 * `studio.prompt_builder`.
 */
export function PromptBuilder({ kind, value, onChange }: { kind: Kind; value: string; onChange: (v: string) => void }) {
  const on = useFeature('studio.prompt_builder');
  const t = useTranslations('studio.builder');
  const groups = GROUPS[kind];
  const [group, setGroup] = React.useState(groups[0].key);
  if (!on) return null;
  const chips = t.raw(`${kind}.${group}`) as string[];
  return (
    <section className="-mt-1 flex flex-col gap-1.5 rounded-md bg-surface-2/70 p-2" aria-label={t('title')} data-testid="prompt-builder">
      <div className="flex items-center gap-1" role="tablist" aria-label={t('title')}>
        <span className="me-1 hidden shrink-0 t-caption text-text-muted sm:inline">{t('title')}</span>
        {groups.map((g) => {
          const Icon = g.icon;
          const active = g.key === group;
          return (
            <button
              key={g.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setGroup(g.key)}
              className={cn('inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-sm px-2 t-label transition-colors sm:h-9 sm:flex-none', active ? 'bg-surface-3 text-text' : 'text-text-muted hover:bg-surface-3/60 hover:text-text')}
              data-testid={`builder-tab-${g.key}`}
            >
              <Icon className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{t(`groups.${g.key}`)}</span>
            </button>
          );
        })}
      </div>
      <div role="tabpanel" className="no-scrollbar -mx-0.5 flex flex-wrap gap-1.5 px-0.5">
        {chips.map((c) => {
          const picked = hasPhrase(value, c);
          return (
            <button
              key={c}
              type="button"
              aria-pressed={picked}
              onClick={() => onChange(togglePhrase(value, c))}
              className={cn(
                'inline-flex min-h-9 items-center gap-1 rounded-full border px-3 t-caption transition-colors',
                picked ? 'border-ember/60 bg-ember/15 text-text' : 'border-line bg-surface-1 text-text-muted hover:border-text-muted/40 hover:text-text',
              )}
              data-testid="builder-chip"
            >
              {picked ? <Check className="size-3 shrink-0" aria-hidden /> : null}
              {c}
            </button>
          );
        })}
      </div>
      <p className="px-0.5 t-caption text-text-muted/90">{t('hint')}</p>
    </section>
  );
}
