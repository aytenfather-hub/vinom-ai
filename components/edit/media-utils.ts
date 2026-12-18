'use client';
import * as React from 'react';
import type { RefItem } from '@/components/studio/reference-uploader';
import type { MediaKind } from '@/lib/types';
import { sampleAudio, sampleImages, sampleVideos } from '@/lib/samples';

/** Standard ratios we snap a source to (used for the mock output + preview frames). */
const RATIOS = ['21:9', '16:9', '3:2', '4:3', '1:1', '4:5', '2:3', '9:16'];

export function closestRatio(w?: number, h?: number) {
  if (!w || !h) return '16:9';
  const target = w / h;
  let best = RATIOS[0];
  let d = Infinity;
  for (const r of RATIOS) {
    const [a, b] = r.split(':').map(Number);
    const dd = Math.abs(Math.log(a / b / target));
    if (dd < d) { d = dd; best = r; }
  }
  return best;
}

export const ratioValue = (r: string) => {
  const [a, b] = r.split(':').map(Number);
  return a && b ? a / b : 16 / 9;
};

/**
 * Generation inputs must be short references. Demo uploads are stored as data: URLs, which are too large
 * for the request body limit — send an `asset:<id>` reference instead (the server resolves ownership in Phase 2).
 */
export function toInput(r: RefItem, label?: string) {
  return { kind: r.kind, url: r.url.startsWith('data:') ? `asset:${r.id}` : r.url, label };
}

/** Fills in width/height/duration for a media item that came without metadata (e.g. ?src=). */
export function useMediaMeta(item: RefItem | null, onMeta: (m: Partial<RefItem>) => void) {
  const cb = React.useRef(onMeta);
  React.useEffect(() => { cb.current = onMeta; });
  React.useEffect(() => {
    if (!item) return;
    const needDims = item.kind !== 'audio' && (!item.width || !item.height);
    const needDur = item.kind !== 'image' && !item.durationSec;
    if (!needDims && !needDur) return;
    let cancelled = false;
    if (item.kind === 'image') {
      const img = new Image();
      img.onload = () => { if (!cancelled) cb.current({ width: img.naturalWidth, height: img.naturalHeight }); };
      img.src = item.url;
    } else {
      const el = document.createElement(item.kind === 'video' ? 'video' : 'audio');
      el.preload = 'metadata';
      el.onloadedmetadata = () => {
        if (cancelled) return;
        const m: Partial<RefItem> = {};
        if (Number.isFinite(el.duration)) m.durationSec = +el.duration.toFixed(2);
        if (el instanceof HTMLVideoElement && el.videoWidth) { m.width = el.videoWidth; m.height = el.videoHeight; }
        cb.current(m);
      };
      el.src = item.url;
    }
    return () => { cancelled = true; };
  }, [item]);
}

/** Build a RefItem from a raw URL (?src=). */
export function refFromUrl(url: string, kind: MediaKind): RefItem {
  const v = sampleVideos.find((x) => x.file === url);
  if (v) return { id: 'src', url, kind: 'video', thumbUrl: v.poster, width: v.width, height: v.height, durationSec: v.duration, name: url.split('/').pop() };
  const im = sampleImages.find((x) => x.file === url);
  if (im) return { id: 'src', url, kind: 'image', thumbUrl: url, width: im.width, height: im.height, name: url.split('/').pop() };
  return { id: 'src', url, kind, thumbUrl: kind === 'image' ? url : undefined, name: url.split('/').pop()?.slice(0, 60) };
}

/** A few demo sources per media kind ("Try a sample"). */
export function sampleRefs(kind: MediaKind): RefItem[] {
  if (kind === 'video') return sampleVideos.slice(0, 4).map((v, i) => ({ id: `sample-v${i}`, url: v.file, kind: 'video', thumbUrl: v.poster, width: v.width, height: v.height, durationSec: v.duration, name: v.file.split('/').pop() }));
  if (kind === 'audio') return sampleAudio.filter((a) => a.name.startsWith('voice')).map((a, i) => ({ id: `sample-a${i}`, url: a.file, kind: 'audio', durationSec: a.duration, name: a.file.split('/').pop() }));
  return [sampleImages[10], sampleImages[3], sampleImages[20], sampleImages[8]].map((im, i) => ({ id: `sample-i${i}`, url: im.file, kind: 'image', thumbUrl: im.file, width: im.width, height: im.height, name: im.file.split('/').pop() }));
}
