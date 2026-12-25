import * as React from 'react';
import { Bomb, Clapperboard, Drama, Earth, Film, Ghost, Hand, Heart, ImageUp, Lamp, MessageSquareQuote, Mic, Package, PartyPopper, PenTool, Rotate3d, Sparkles, Timer, TreePine, ZoomIn } from 'lucide-react';
import { SampleImage } from '@/components/media/sample-media';
import { cn } from '@/lib/utils';
import type { AppArt, MiniApp } from './catalog';

/** Designed covers for templates that have no fitting real result yet: a mark, never a pretend «example». */
const ART: Record<AppArt, { icon: React.ElementType; bg: string }> = {
  earth: { icon: Earth, bg: 'radial-gradient(120% 90% at 50% 110%, #2b7fff 0%, #0b2a66 38%, #050912 72%)' },
  box: { icon: Package, bg: 'linear-gradient(140deg, #ff4f1a 0%, #b3135f 55%, #2a0b3d 100%)' },
  film: { icon: Film, bg: 'linear-gradient(150deg, #c8a77a 0%, #6d5235 50%, #231a10 100%)' },
  bullet: { icon: Timer, bg: 'linear-gradient(160deg, #1d2b3a 0%, #0f5f78 50%, #04121a 100%)' },
  zoom: { icon: ZoomIn, bg: 'repeating-radial-gradient(circle at 50% 50%, #ff4f1a 0 6px, #1a0a05 6px 22px)' },
  rotate: { icon: Rotate3d, bg: 'conic-gradient(from 0deg, #ff4f1a, #7a3cff, #00b3ff, #ff4f1a)' },
  boom: { icon: Bomb, bg: 'radial-gradient(90% 90% at 50% 60%, #ffd24a 0%, #ff6a00 35%, #7a1500 65%, #120400 100%)' },
  inflate: { icon: Sparkles, bg: 'radial-gradient(70% 70% at 40% 35%, #ffd1f0 0%, #ff6fd0 40%, #6b1aa8 100%)' },
  anime: { icon: Drama, bg: 'linear-gradient(160deg, #7ad7ff 0%, #ff8fd8 55%, #ffe17a 100%)' },
  tree: { icon: TreePine, bg: 'radial-gradient(80% 80% at 50% 30%, #2f8f4e 0%, #0f3d22 55%, #4a0a0a 100%)' },
  fireworks: { icon: PartyPopper, bg: 'radial-gradient(80% 80% at 50% 30%, #ffcc4d 0%, #4b2a8a 50%, #0a0a24 100%)' },
  heart: { icon: Heart, bg: 'linear-gradient(160deg, #ff9ab8 0%, #d6245e 60%, #3d0716 100%)' },
  pumpkin: { icon: Ghost, bg: 'radial-gradient(80% 80% at 50% 70%, #ff8a1f 0%, #5a1d6e 60%, #0d0614 100%)' },
  dragon: { icon: Lamp, bg: 'radial-gradient(80% 80% at 50% 40%, #ffcf4a 0%, #d01818 50%, #3a0303 100%)' },
  sketch: { icon: PenTool, bg: 'linear-gradient(150deg, #f4efe6 0%, #9aa3ad 55%, #2b3138 100%)' },
  photo: { icon: ImageUp, bg: 'linear-gradient(150deg, #e2c9a0 0%, #8a6a45 55%, #2a1e12 100%)' },
  clay: { icon: Hand, bg: 'radial-gradient(80% 80% at 50% 40%, #f2a272 0%, #b8562e 55%, #3b160a 100%)' },
  logo: { icon: Clapperboard, bg: 'radial-gradient(90% 90% at 50% 50%, #ff7a3d 0%, #3a1206 55%, #050302 100%)' },
  // a talking portrait: no sample shows a face speaking (the earlier cover was a barista pouring coffee)
  talk: { icon: Mic, bg: 'radial-gradient(90% 90% at 50% 35%, #ffb37a 0%, #c2410c 45%, #1f0b05 100%)' },
  comic: { icon: MessageSquareQuote, bg: 'linear-gradient(140deg, #ffe14d 0%, #ff4f6d 55%, #2a1aa8 100%)' },
};

export function AppCover({ app, sizes, priority, className }: { app: MiniApp; sizes: string; priority?: boolean; className?: string }) {
  if (app.cover) return <SampleImage src={app.cover} sizes={sizes} priority={priority} className={className} />;
  const a = ART[app.art ?? 'rotate'];
  const Icon = a.icon;
  return (
    <div className={cn('grid place-items-center', className)} style={{ background: a.bg }} aria-hidden data-testid="app-art">
      <span className="grid aspect-square h-[44%] max-h-24 place-items-center rounded-full bg-black/25 ring-1 ring-white/20 backdrop-blur-sm">
        <Icon className="size-1/2 text-white drop-shadow" strokeWidth={1.6} />
      </span>
    </div>
  );
}
