'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import { ArrowRight, Sparkles, TrendingUp, Wrench } from 'lucide-react';
import { Segmented } from '@/components/ui/controls';
import { Badge } from '@/components/ui/badge';
import { GenArt } from '@/components/media/gen-art';
import { Link } from '@/i18n/navigation';
import { staffOnlySection } from '@/config/availability';
import { changelog, type ChangeTag } from '@/lib/content/changelog';
import { duration, ease } from '@/lib/motion';
import { fmtDate } from '@/lib/utils';

const tagStyle: Record<ChangeTag, { variant: 'new' | 'pro' | 'neutral'; Icon: typeof Sparkles }> = {
  new: { variant: 'new', Icon: Sparkles },
  improved: { variant: 'pro', Icon: TrendingUp },
  fixed: { variant: 'neutral', Icon: Wrench },
};

export function ChangeTagBadge({ tag, label }: { tag: ChangeTag; label: string }) {
  const { variant, Icon } = tagStyle[tag];
  return <Badge variant={variant} className="h-6 gap-1 px-2"><Icon className="size-3" aria-hidden />{label}</Badge>;
}

export function ChangelogTimeline() {
  const t = useTranslations('content');
  const locale = useLocale();
  const loc = locale === 'ar' ? 'ar' : 'en';
  const [filter, setFilter] = React.useState<'all' | ChangeTag>('all');
  const entries = changelog.filter((e) => filter === 'all' || e.changes.some((c) => c.tag === filter));

  return (
    <div>
      <Segmented
        ariaLabel={t('changelog.filter')}
        value={filter}
        onChange={setFilter}
        layoutId="changelog-filter"
        className="mb-10 flex-nowrap"
        options={[
          { value: 'all', label: t('changelog.all') },
          { value: 'new', label: t('changelog.tags.new') },
          { value: 'improved', label: t('changelog.tags.improved') },
          { value: 'fixed', label: t('changelog.tags.fixed') },
        ]}
      />
      <ol className="relative flex flex-col gap-12 border-s border-line ps-6 md:ms-[168px] md:ps-10">
        {entries.map((e) => (
          <motion.li
            key={e.id}
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '0px 0px -40px 0px' }}
            transition={{ duration: duration.slow, ease: ease.brand }}
            className="relative"
            id={`v${e.version}`}
          >
            <span aria-hidden className="absolute -start-[31px] top-1.5 size-3 rounded-full border-2 border-ink bg-text md:-start-[47px]" />
            <div className="mb-3 flex flex-wrap items-center gap-2 md:absolute md:-start-[208px] md:top-0 md:mb-0 md:w-[150px] md:flex-col md:items-end md:gap-1 md:text-end">
              <time dateTime={e.date} className="t-label text-text">{fmtDate(e.date, locale, { dateStyle: 'medium' })}</time>
              <span className="font-mono text-[12px] text-text-muted" dir="ltr">v{e.version}</span>
            </div>
            <div className="grid gap-5 rounded-lg border border-line bg-surface-1 p-5 sm:grid-cols-[minmax(0,1fr)_160px] md:p-6">
              <div className="min-w-0">
                <h2 className="text-[20px] font-bold leading-snug text-text">{e.title[loc]}</h2>
                <p className="mt-2 t-body text-text-muted">{e.summary[loc]}</p>
                <ul className="mt-4 flex flex-col gap-3">
                  {e.changes.filter((c) => filter === 'all' || c.tag === filter).map((c, i) => (
                    <li key={i} className="flex flex-col items-start gap-1.5 sm:flex-row sm:gap-3">
                      <span className="shrink-0 sm:w-[104px]"><ChangeTagBadge tag={c.tag} label={t(`changelog.tags.${c.tag}`)} /></span>
                      <span className="t-body text-text">{c.text[loc]}</span>
                    </li>
                  ))}
                </ul>
                {e.href && !staffOnlySection(e.href) ? (
                  <Link href={e.href} className="mt-5 inline-flex min-h-10 items-center gap-1.5 t-label text-text hover:underline">
                    {t('changelog.tryIt')}<ArrowRight className="size-4 rtl:-scale-x-100" />
                  </Link>
                ) : null}
              </div>
              <GenArt seed={e.seed} className="aspect-video w-full max-sm:hidden sm:aspect-square" />
            </div>
          </motion.li>
        ))}
      </ol>
    </div>
  );
}
