'use client';
import type { ExploreItem } from '@/lib/types';
import { ExploreCard } from './explore-card';
import { Masonry } from './masonry';

const ratio = (i: ExploreItem) => (i.kind === 'audio' ? 1 : i.height / Math.max(1, i.width));
const keyOf = (i: ExploreItem) => i.id;

/** "More like this" — same masonry + cards as the feed (cards morph into the hero on click). */
export function RelatedGrid({ items }: { items: ExploreItem[] }) {
  return <Masonry items={items} getRatio={ratio} getKey={keyOf} render={(item) => <ExploreCard item={item} />} />;
}
