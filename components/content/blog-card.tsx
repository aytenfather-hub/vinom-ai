import { GenArt } from '@/components/media/gen-art';
import { Link } from '@/i18n/navigation';
import type { BlogPost } from '@/lib/content/blog';
import { cn, fmtDate } from '@/lib/utils';
import type { Locale } from '@/lib/types';

export function BlogCard({ post, locale, categoryLabel, minutesLabel, featured, className }: {
  post: BlogPost; locale: Locale; categoryLabel: string; minutesLabel: string; featured?: boolean; className?: string;
}) {
  return (
    <article className={cn('group relative flex flex-col gap-4', featured && 'md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] md:items-center md:gap-10', className)}>
      <div className="overflow-hidden rounded-lg">
        <GenArt seed={post.seed} rounded={false} className={cn('w-full transition-transform duration-500 ease-[var(--ease-brand)] group-hover:scale-[1.03] motion-reduce:transform-none', featured ? 'aspect-[16/10]' : 'aspect-[16/10]')} />
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 t-caption text-text-muted">
          <span className="text-text">{categoryLabel}</span>
          <span aria-hidden>·</span>
          <time dateTime={post.date}>{fmtDate(post.date, locale)}</time>
          <span aria-hidden>·</span>
          <span>{minutesLabel}</span>
        </p>
        <h3 className={cn('font-bold text-text text-balance', featured ? 't-display-m' : 'text-[19px] leading-snug')}>
          <Link href={`/blog/${post.slug}`} className="after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ultra">{post.title[locale]}</Link>
        </h3>
        <p className={cn('text-text-muted text-pretty', featured ? 't-body-l' : 't-body line-clamp-3')}>{post.excerpt[locale]}</p>
      </div>
    </article>
  );
}
