import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { ToolCard } from '@/components/marketing/tool-card';
import { Reveal } from '@/components/motion/reveal';
import { TOOL_CATEGORY_ORDER, toolsByCategory, tools } from '@/lib/catalog/tools';
import type { ToolCategory } from '@/lib/types';
import { cn } from '@/lib/utils';

export const TOOL_CATEGORIES: ToolCategory[] = TOOL_CATEGORY_ORDER;

/** `hidden`: slugs of tools that are not ready yet (lib/server/ready hiddenTools()): no card, not counted. */
const shown = (c: ToolCategory, hidden?: string[]) => toolsByCategory(c).filter((x) => !hidden?.includes(x.slug));

/** Category chips (links). Active = surface-3 chip + ember underline. */
export function ToolCategoryNav({ active, hidden }: { active: ToolCategory | 'all'; hidden?: string[] }) {
  const t = useTranslations('tools');
  const items: { key: ToolCategory | 'all'; href: string; label: string; n: number }[] = [
    { key: 'all', href: '/tools', label: t('all'), n: tools.filter((x) => !hidden?.includes(x.slug)).length },
    ...TOOL_CATEGORIES.map((c) => ({ key: c, href: `/tools/${c}`, label: t(`cat.${c}`), n: shown(c, hidden).length })),
  ];
  return (
    <nav aria-label={t('nav')} className="no-scrollbar -mx-4 mb-10 flex gap-1 overflow-x-auto border-b border-line px-4 md:mx-0 md:px-0">
      {items.map((it) => {
        const on = it.key === active;
        return (
          <Link
            key={it.key}
            href={it.href}
            aria-current={on ? 'page' : undefined}
            data-testid={`tools-cat-${it.key}`}
            className={cn('relative flex h-11 shrink-0 items-center gap-1.5 px-3 t-label transition-colors', on ? 'text-text' : 'text-text-muted hover:text-text')}
          >
            {it.label}
            <span className="rounded-full bg-surface-3 px-1.5 py-0.5 font-mono text-[10px] text-text-muted">{it.n}</span>
            {on ? <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-ember" /> : null}
          </Link>
        );
      })}
    </nav>
  );
}

/** `prices`: live "from" prices by tool slug (lib/server/display-prices toolPrices()). */
export function ToolGrid({ category, prices, hidden }: { category: ToolCategory; prices?: Record<string, number>; hidden?: string[] }) {
  return (
    <Reveal className="grid gap-4 xs:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" stagger={0.05}>
      {shown(category, hidden).map((tool) => <ToolCard key={tool.slug} tool={tool} cost={prices?.[tool.slug]} />)}
    </Reveal>
  );
}

export function ToolCategorySection({ category, withLink = true, prices, hidden }: { category: ToolCategory; withLink?: boolean; prices?: Record<string, number>; hidden?: string[] }) {
  const t = useTranslations('tools');
  const cat = t(`cat.${category}`);
  return (
    <section aria-labelledby={`cat-${category}`} className="scroll-mt-24" id={category}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="flex max-w-2xl flex-col gap-2">
          <h2 id={`cat-${category}`} className="t-display-m">
            {cat} <span className="align-middle font-mono text-[14px] font-medium text-text-muted">{t('count', { n: shown(category, hidden).length })}</span>
          </h2>
          <p className="t-body text-text-muted">{t(`catIntro.${category}`)}</p>
        </div>
        {withLink ? (
          <Link href={`/tools/${category}`} className="inline-flex h-10 items-center gap-1.5 rounded-md px-2 t-label text-text-muted hover:text-text">
            {t('seeCategory', { category: cat })}<ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
          </Link>
        ) : null}
      </div>
      <ToolGrid category={category} prices={prices} hidden={hidden} />
    </section>
  );
}
