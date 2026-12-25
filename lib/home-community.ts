import { sampleImages, sampleVideos } from '@/lib/samples';

const AUTHORS = ['layla.creates', 'rami.frames', 'nora.studio', 'sami.makes', 'hala.ai', 'yousef.film'];

/** Deterministic mix of sample images and videos (every 3rd tile is a video). */
export function communityItems(count = 12) {
  return Array.from({ length: count }, (_, i) => {
    const isVideo = i % 3 === 1;
    const v = sampleVideos[(i * 5) % sampleVideos.length];
    const im = sampleImages[(i * 7) % sampleImages.length];
    return isVideo
      ? { id: `c${i}`, kind: 'video' as const, src: v.file, poster: v.poster, width: v.width, height: v.height, author: AUTHORS[i % AUTHORS.length] }
      : { id: `c${i}`, kind: 'image' as const, src: im.file, poster: undefined, width: im.width, height: im.height, author: AUTHORS[i % AUTHORS.length] };
  });
}
