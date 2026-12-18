import type { L10n } from '@/lib/types';
import type { PresetCategory } from '@/lib/catalog/presets';

/** Client-safe preset (the hidden prompt never leaves the server). */
export interface PublicPreset {
  id: string;
  category: PresetCategory;
  name: L10n;
  description: L10n;
  kind: 'video' | 'image';
  models: string[];
  seed: string;
  popularity: number;
  isNew: boolean;
  /** Original catalog order (used as a stable tie-breaker). */
  order: number;
}

export const presetHref = (p: Pick<PublicPreset, 'id' | 'kind'>) => `/app/${p.kind}?preset=${encodeURIComponent(p.id)}`;
