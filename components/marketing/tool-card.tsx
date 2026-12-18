import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { Badge } from '@/components/ui/badge';
import { Credits } from '@/components/ui/spark';
import { Icon } from '@/components/ui/icon';
import { GenArt } from '@/components/media/gen-art';
import { TiltCard } from '@/components/motion/tilt-card';
import type { ToolDef } from '@/lib/catalog/tools';
import { cn, l10n } from '@/lib/utils';

export function ToolCard({ tool, className, compact }: { tool: ToolDef; className?: string; compact?: boolean }) {
  const t = useTranslations('tools');
  const locale = useLocale();
  const name = l10n(tool.name, locale);
  return (
    <TiltCard className={cn('h-full rounded-lg', className)}>
      <Link
        href={tool.href}
        aria-label={t('open', { tool: name })}
        data-testid={`tool-card-${tool.slug}`}
        className="group flex h-full flex-col overflow-hidden rounded-lg border border-line bg-surface-1 transition-colors hover:bg-surface-2"
      >
        <div className={cn('relative overflow-hidden', compact ? 'aspect-[2/1]' : 'aspect-[16/9]')}>
          <GenArt seed={tool.seed} rounded={false} className="absolute inset-0 transition-transform duration-500 ease-[var(--ease-brand)] group-hover:scale-105" />
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid size-12 place-items-center rounded-md border border-bone/15 bg-scrim text-bone backdrop-blur-sm"><Icon name={tool.icon} className="size-5" /></span>
          </span>
          {tool.tags?.length ? (
            <span className="absolute start-3 top-3 flex gap-1">
              {tool.tags.map((tag) => <Badge key={tag} variant={tag === 'new' ? 'new' : tag === 'pro' ? 'pro' : 'neutral'}>{t(`tags.${tag}`)}</Badge>)}
            </span>
          ) : null}
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-4">
          <h3 className="text-[16px] font-semibold text-text">{name}</h3>
          <p className="line-clamp-2 t-caption text-text-muted">{l10n(tool.description, locale)}</p>
          <div className="mt-auto flex items-center gap-1.5 pt-2 t-caption text-text-muted">
            {t('from')} <Credits value={tool.fromCost} className="text-ember-ink" />
          </div>
        </div>
      </Link>
    </TiltCard>
  );
}
