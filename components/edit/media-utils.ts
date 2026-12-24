'use client';
import * as React from 'react';
import { inputUrl, type RefItem } from '@/components/studio/reference-uploader';
import type { MediaKind } from '@/lib/types';
import { sampleAudio, sampleImages, sampleVideos } from '@/lib/samples';
import { realMedia } from '@/lib/real-media';
import { SITE_MEDIA_BASE } from '@/lib/site-media';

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
  return { kind: r.kind, url: inputUrl(r), label };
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

/** A demo sample (a /samples/ path or our public site-media file) that is not yet in the user's library. */
export function isUnsavedSample(r: RefItem | null | undefined): r is RefItem {
  if (!r || r.assetId || r.url.startsWith('data:')) return false;
  return r.url.startsWith('/samples/') || r.url.includes('/storage/v1/object/public/site-media/') || r.url.startsWith(SITE_MEDIA_BASE);
}

/**
 * The sample's file, ready to upload to the user's library: generation only accepts the caller's own files
 * (that check stays on the server), so a sample is copied there first, through the normal upload checks.
 */
export async function sampleFile(r: RefItem): Promise<File> {
  const src = realMedia(r.url) ?? r.url;
  const res = await fetch(src);
  if (!res.ok) throw new Error(`sample ${res.status}`);
  const blob = await res.blob();
  const name = (r.name ?? src.split('/').pop() ?? 'sample').slice(0, 120);
  return new File([blob], name, { type: blob.type || (r.kind === 'audio' ? 'audio/mpeg' : r.kind === 'video' ? 'video/mp4' : 'image/jpeg') });
}

/**
 * Demo speech for Dubbing: a real VINOM result about VINOM (an invented presenter, Gulf Arabic, voiced by our
 * library voice Hamdan, lip-synced). Never a customer's or brand kit's content.
 */
export function talkingSamples(): RefItem[] {
  return [{ id: 'sample-dub-vinom', url: '/samples/videos/dub-vinom-gulf.mp4', kind: 'video', thumbUrl: '/samples/videos/dub-vinom-gulf.jpg', width: 768, height: 1344, durationSec: 7.6, name: 'vinom-ar.mp4' }];
}

/** The earlier talking sample (replaced 2026-12-24: it carried a private account's brand). Kept, not used. */
export function talkingSamplesLegacy(): RefItem[] {
  const url = realMedia('/samples/videos/talk-01.mp4');
  return url ? [{ id: 'sample-talk-01', url: '/samples/videos/talk-01.mp4', kind: 'video', thumbUrl: realMedia('/samples/videos/talk-01.jpg') ?? undefined, width: 432, height: 756, durationSec: 5.1, name: 'talk-01.mp4' }] : [];
}
