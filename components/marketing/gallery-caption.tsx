'use client';
import * as React from 'react';
import { useCatalog } from '@/lib/api/catalog';
import { REAL_MEDIA_DEFAULT } from '@/lib/real-media';

/**
 * Picks the home example's caption with the same rule MediaTile uses to pick its picture (flag ui.real_media):
 * the real prompt + "Try the same idea" only while the tile shows our real result, so the words always match
 * the picture; the earlier caption otherwise.
 */
export function GalleryCaption({ real, fallback }: { real: React.ReactNode; fallback: React.ReactNode }) {
  const catalog = useCatalog();
  const on = catalog.data ? catalog.data.flags?.['ui.real_media'] === true : REAL_MEDIA_DEFAULT;
  return <>{on ? real : fallback}</>;
}
