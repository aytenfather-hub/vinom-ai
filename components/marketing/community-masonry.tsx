import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { DemoTag } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { MediaTile } from '@/components/media/media-tile';
import { cn } from '@/lib/utils';
import { REAL_MEDIA_DEFAULT } from '@/lib/real-media';
import { galleryRecipe, recipeModelName, recipeOpts } from '@/lib/catalog/home-gallery';
import { TryIdeaButton } from '@/components/marketing/try-idea-button';
import { globalTiles, mixGlobal, type MixTile } from '@/lib/catalog/global-gallery';
import { GalleryCaption } from '@/components/marketing/gallery-caption';

export { communityItems } from '@/lib/home-community';
import { communityItems } from '@/lib/home-community';

/** Signature #5 — masonry gallery; videos play on hover (desktop) / while in view (touch) via MediaTile. */
type Tile = MixTile;

export function CommunityMasonry({ count = 16, className, tryIdea = false, global = false }: { count?: number; className?: string; tryIdea?: boolean; global?: boolean }) {
  const t = useTranslations('home.community');
  const tc = useTranslations('common');
  const prompts = t.raw('items') as string[];
  return (
    // even columns, no ragged ends: filled column by column (4 tiles = 6 rows each: 2 tall + 2 short, staggered);
    // 4 columns on desktop, the 4th column hides on tablet, the 3rd and 4th on phones
    <div className={cn('grid grid-flow-col auto-cols-fr gap-3 [grid-template-rows:repeat(6,6.5rem)] md:[grid-template-rows:repeat(6,8.5rem)] lg:[grid-template-rows:repeat(6,10.5rem)]', className)}>
      {(global ? mixGlobal<Tile>(communityItems(count), globalTiles()) : (communityItems(count) as Tile[])).map((it: Tile, i) => {
        // switch home.try_same_idea: the real prompt, model and a "Try the same idea" button (only where the tile
        // shows our real result, so the words match the picture); otherwise the earlier caption
        const r = tryIdea && REAL_MEDIA_DEFAULT ? it.recipe ?? galleryRecipe(it.src) : null;
        // a worldwide tile always says what it really shows (its real prompt), even with the switch above off
        const words = it.recipe ? it.recipe.prompt : prompts[i % prompts.length];
        const real = r ? (r.kind === 'video' ? r.motion ?? r.prompt : r.prompt) : words;
        // what the picture really shows (our real result is what the live site serves)
        const alt = r ? r.still ?? r.prompt : words;
        return (
        <figure
          key={it.id}
          className={cn('group/fig relative overflow-hidden rounded-md', (i % 4 + Math.floor(i / 4)) % 2 === 0 && 'row-span-2', i >= 12 ? 'hidden lg:block' : i >= 8 ? 'hidden md:block' : '')}
          data-reveal
        >
          <Link href="/explore" className="block size-full" aria-label={alt}>
            <MediaTile kind={it.kind} src={it.src} poster={it.poster} item={it.item} alt={alt} sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw" className="size-full" />
          </Link>
          {(() => {
            const old = (
          <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-1.5 bg-[linear-gradient(0deg,var(--scrim),transparent)] p-3 pt-10 transition-opacity duration-200 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/fig:opacity-100">
            <span className="line-clamp-2 t-caption text-bone" {...(it.recipe ? { dir: 'ltr', lang: 'en' } : {})}>{words}</span>
            <span className="flex items-center gap-1.5 t-caption text-bone/80">
              <Avatar seed={it.author} name={it.author} size={18} />
              <span className="truncate" dir="ltr">@{it.author}</span>
              <DemoTag label={tc('demo')} className="ms-auto" />
            </span>
          </figcaption>
            );
            return r ? <GalleryCaption fallback={old} real={<figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-1.5 bg-[linear-gradient(0deg,var(--scrim),transparent)] p-2.5 pt-8 md:gap-2 md:p-3 md:pt-12 transition-opacity duration-200 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/fig:opacity-100 [@media(hover:hover)]:group-focus-within/fig:opacity-100">
              <span className="line-clamp-1 t-caption text-bone md:line-clamp-2" dir="ltr" lang="en">{real}</span>
              <span className="flex flex-wrap items-center justify-between gap-2" data-testid="gallery-real">
                <span className="hidden t-caption text-bone/80 md:inline">{t('madeWith', { model: recipeModelName(r) })}</span>
                <TryIdeaButton kind={r.kind} prompt={r.prompt} opts={recipeOpts(r)} />
              </span>
            </figcaption>} /> : old;
          })()}
        </figure>
        );
      })}
    </div>
  );
}
