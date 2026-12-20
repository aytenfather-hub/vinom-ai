'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'motion/react';
import { Segmented } from '@/components/ui/controls';
import { ease } from '@/lib/motion';

import { useSessionState } from '@/lib/use-session-state';
type Kind = 'all' | 'image' | 'video' | 'audio';

/** Kind filter for the /models grid. Cards are server-rendered and passed in as nodes. */
export function ModelsBrowser({ cards }: { cards: { slug: string; kind: Exclude<Kind, 'all'>; node: React.ReactNode }[] }) {
  const t = useTranslations('models');
  const [kind, setKind] = useSessionState<Kind>('kind', 'all');
  const shown = kind === 'all' ? cards : cards.filter((c) => c.kind === kind);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={kind}
          onChange={setKind}
          ariaLabel={t('filterLabel')}
          layoutId="models-kind"
          options={(['all', 'image', 'video', 'audio'] as const).map((k) => ({ value: k, label: <span data-testid={`models-filter-${k}`}>{t(`kind.${k}`)}</span> }))}
        />
        <span className="t-caption text-text-muted" aria-live="polite">{t('count', { n: shown.length })}</span>
      </div>
      <motion.ul layout className="grid gap-4 xs:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <AnimatePresence initial={false} mode="popLayout">
          {shown.map((c) => (
            <motion.li
              key={c.slug}
              layout
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.24, ease: ease.brand }}
            >
              {c.node}
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ul>
    </div>
  );
}
