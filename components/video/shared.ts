'use client';
import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import type { RefItem } from '@/components/studio/reference-uploader';
import type { Character } from '@/lib/types';

export type VideoTab = 'create' | 'edit' | 'motion';
export type VideoRes = '480p' | '720p' | '768p' | '1080p' | '2K' | '4K';
export type EditOp = 'extend' | 'replace' | 'background' | 'lipsync' | 'voice' | 'fps' | 'resolution';
export const EDIT_OPS: EditOp[] = ['extend', 'replace', 'background', 'lipsync', 'voice', 'fps', 'resolution'];
/** Every ratio a video model can offer; each model shows the ones its provider takes (lib/catalog/models.ts). */
export const VIDEO_RATIOS = ['auto', '16:9', '9:16', '1:1', '4:3', '3:4', '21:9'];
export const RES_RANK: Record<string, number> = { '480p': 0, '720p': 1, '768p': 1, '1080p': 2, '2K': 2, '4K': 3 };

export interface CreateState {
  model: string;
  preset: string | null;
  prompt: string;
  start: RefItem | null;
  end: RefItem | null;
  multiShot: boolean;
  sound: boolean;
  elements: RefItem[];
  duration: number;
  aspect: string;
  resolution: VideoRes;
  bitrate: 'standard' | 'high';
}

export interface EditState {
  model: string;
  src: RefItem | null;
  op: EditOp;
  extendBy: number;
  nextPrompt: string;
  target: string;
  replacement: string;
  bgPrompt: string;
  bgImage: RefItem | null;
  script: string;
  lang: 'ar' | 'en';
  voice: string;
  /** lip-sync (flag studio.lipsync): the voice file from the library the person will say */
  voiceFile: RefItem | null;
  fps: 24 | 30 | 60;
  targetRes: '720p' | '1080p' | '4K';
}

export interface MotionState {
  character: RefItem | null;
  motion: RefItem | null;
  prompt: string;
  duration: number;
  resolution: '720p' | '1080p';
}

export const VOICES = [
  { id: 'layla', name: 'Layla', lang: 'ar' },
  { id: 'omar', name: 'Omar', lang: 'ar' },
  { id: 'noor', name: 'Noor', lang: 'ar' },
  { id: 'nova', name: 'Nova', lang: 'en' },
  { id: 'atlas', name: 'Atlas', lang: 'en' },
  { id: 'iris', name: 'Iris', lang: 'en' },
] as const;

export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
/** Uploaded media are data URLs — send a short asset reference instead (inputs.url is capped server-side). */
export { inputUrl } from '@/components/studio/reference-uploader';

/** Characters for @mentions (GET /api/characters). Tolerates a missing route / empty list. */
export function useMentionCharacters() {
  return useQuery({
    queryKey: ['characters', 'mentions'],
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      try {
        const r = await api<{ items?: Character[] }>('/api/characters');
        return (r.items ?? []).filter((c) => c.status === 'ready');
      } catch {
        return [] as Character[];
      }
    },
  });
}

/** Reads a video's duration when the picked item does not carry one (e.g. ?src= links). */
export function useVideoDuration(item: RefItem | null, onDuration: (sec: number) => void) {
  const cb = React.useRef(onDuration);
  React.useEffect(() => { cb.current = onDuration; });
  React.useEffect(() => {
    if (!item || item.kind !== 'video' || item.durationSec) return;
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    const done = () => { if (Number.isFinite(v.duration) && v.duration > 0) cb.current(+v.duration.toFixed(2)); };
    v.addEventListener('loadedmetadata', done);
    v.src = item.url;
    return () => { v.removeEventListener('loadedmetadata', done); v.removeAttribute('src'); v.load(); };
  }, [item]);
}
