'use client';
import * as React from 'react';
import { preload } from 'react-dom';
import wall from '@/config/hero-wall.json';
import { useCatalog } from '@/lib/api/catalog';
import { useReducedMotionSafe } from '@/lib/use-reduced-motion';
import { heightCap, netInfo, pickSize, posterSrcSet, posterUrl, videoSources, type ShowcaseItem } from '@/lib/showcase';
import { cn } from '@/lib/utils';
import { SITE_MEDIA_BASE } from '@/lib/site-media';

const BASE = SITE_MEDIA_BASE;
/** `hq`: v1 poster key → the same picture at top quality (v2 renditions); a poster without one keeps its v1 file */
type Wall = { posters: string[]; videos: Record<string, string>; hq?: Record<string, ShowcaseItem> };
const W = wall as Wall;
/**
 * a wall column is ~26vw wide on md+ (5 columns over a 130% wide tilted wall); on phones 3 columns share that width
 * with their gaps, ~40vw (measured 170 css px on a 412 px phone). Saying 45vw made phones fetch the 960 px posters:
 * twice the bytes for a dimmed backdrop, with the 480 px one already sharper than the screen (2.8 px per css px).
 */
export const TILE_SIZES = '(min-width: 768px) 26vw, 40vw';
type NavExtras = Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };

/** Clips play only on a capable, wide, non-data-saving device; everything else gets the still wall (posters). */
function canPlayClips() {
  if (typeof window === 'undefined') return false;
  const nav = navigator as NavExtras;
  if (nav.connection?.saveData || /(^|-)2g|3g/.test(nav.connection?.effectiveType ?? '')) return false;
  if ((nav.deviceMemory ?? 4) < 4 || (nav.hardwareConcurrency ?? 4) < 4) return false;
  return window.matchMedia('(min-width: 768px)').matches;
}

/**
 * Hero background (flag `ui.hero_wall`): a tilted wall of real VINOM results drifting slowly in alternating
 * columns, under a scrim and a moving ember glow. Light by design: posters are small WebPs; at most one short
 * muted clip per column, loaded after idle on capable devices only, paused off-screen; reduced motion = still.
 */
export function HeroWall({ className, initialOn = false }: { className?: string; initialOn?: boolean }) {
  const catalog = useCatalog();
  // the server's answer renders the wall in the first HTML; the live catalog takes over once loaded
  const on = (catalog.data?.flags?.['ui.hero_wall'] ?? initialOn) === true && !!process.env.NEXT_PUBLIC_SUPABASE_URL;
  const reduce = useReducedMotionSafe();
  const ref = React.useRef<HTMLDivElement>(null);
  const [clips, setClips] = React.useState(false);
  const [clipH, setClipH] = React.useState(0);
  const [visible, setVisible] = React.useState(true);

  React.useEffect(() => {
    if (!on || reduce || !canPlayClips()) return;
    // clip rendition for this screen, by the tile's short side (its width: a column of a 130% wide wall)
    const tileW = (window.innerWidth * 1.3) / 5;
    setClipH(Math.ceil(tileW * Math.min(window.devicePixelRatio || 1, 2)));
    const id = window.setTimeout(() => setClips(true), 2500); // after the hero and first paint settle
    return () => clearTimeout(id);
  }, [on, reduce]);

  React.useEffect(() => {
    if (!on || !ref.current) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [on]);

  React.useEffect(() => {
    ref.current?.querySelectorAll('video').forEach((v) => { if (visible) v.play().catch(() => {}); else v.pause(); });
  }, [visible, clips]);

  if (!on) return null;
  const cols = 5;
  const per = Math.ceil(W.posters.length / cols);
  const columns = Array.from({ length: cols }, (_, c) => W.posters.slice(c * per, c * per + per));
  // the first tile of the first column is on every screen: fetch it from the <head>, before the wall is parsed
  const lead = W.hq?.[columns[0][1 % columns[0].length]];
  if (lead) preload(posterUrl(lead, pickSize(lead.poster, 640), 'avif'), { as: 'image', type: 'image/avif', imageSrcSet: posterSrcSet(lead, 'avif'), imageSizes: TILE_SIZES, fetchPriority: 'high' });

  return (
    <div ref={ref} aria-hidden data-testid="hero-wall" className={cn('hero-wall pointer-events-none absolute inset-0 -z-10 overflow-hidden', !visible && 'hero-wall-paused', className)}>
      {/* the wall is a backdrop: dimmed so the headline, the nav and the prompt box stay readable on any tile */}
      <div className="hero-wall-dim absolute inset-0">
      <div className="hero-wall-tilt absolute -inset-x-[15%] -inset-y-1/4 flex gap-3 md:gap-4">
        {columns.map((list, c) => (
          <div key={c} className={cn('flex-1', c >= 3 && 'hidden md:block')}>
            {/* the list twice → seamless loop; odd columns drift the other way */}
            <div className={cn('hero-wall-col flex flex-col gap-3 md:gap-4', c % 2 ? 'hero-wall-down' : 'hero-wall-up')} style={{ animationDuration: `${70 + c * 9}s` }}>
              {[...list, ...list].map((p, i) => {
                const clip = clips && i === 1 ? W.videos[p] : undefined; // one clip per column, the rest stay stills
                const hq = W.hq?.[p];
                const hqClip = clip && hq?.video?.length ? videoSources(hq, pickSize(hq.video, clipH, 1, heightCap(netInfo()))) : null;
                // tiles on the first screen (measured on phones and desktops): rising columns start at the top of
                // the list (rows 0–4), sinking ones half-way (rows 3–5). Those load at once — the columns a phone
                // hides stay lazy so they are never fetched there; the first tile of each phone column comes first.
                const onScreen = c < 3 && (c % 2 ? i >= 3 && i <= 5 : i <= 4);
                const loading = onScreen ? 'eager' : 'lazy';
                const priority = onScreen && (c % 2 ? i === 3 : i === 1) ? 'high' : undefined;
                return (
                  <div key={i} className="aspect-[4/5] w-full overflow-hidden rounded-lg bg-surface-2">
                    {clip ? (
                      hqClip && hq ? (
                        <video poster={posterUrl(hq, pickSize(hq.poster, 960))} muted loop playsInline autoPlay preload="none" className="size-full object-cover">
                          {hqClip.map((s) => <source key={s.src} src={s.src} type={s.type} />)}
                        </video>
                      ) : (
                        <video src={BASE + clip} poster={BASE + p} muted loop playsInline autoPlay preload="none" className="size-full object-cover" />
                      )
                    ) : hq ? (
                      <picture className="block size-full">
                        <source type="image/avif" srcSet={posterSrcSet(hq, 'avif')} sizes={TILE_SIZES} />
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={posterUrl(hq, pickSize(hq.poster, 640))} srcSet={posterSrcSet(hq, 'webp')} sizes={TILE_SIZES} alt="" loading={loading} fetchPriority={priority} decoding="async" width={640} height={800} className="size-full object-cover" />
                      </picture>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={BASE + p} alt="" loading={loading} fetchPriority={priority} decoding="async" width={640} height={800} className="size-full object-cover" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      </div>
      {/* scrim keeps the headline readable; the ember glow drifts slowly over the wall */}
      <div className="absolute inset-0 bg-[radial-gradient(55%_50%_at_50%_45%,color-mix(in_oklab,var(--bg)_96%,transparent),color-mix(in_oklab,var(--bg)_72%,transparent)_70%,color-mix(in_oklab,var(--bg)_86%,transparent))]" />
      <div className="absolute inset-x-0 top-0 h-28 bg-[linear-gradient(180deg,var(--bg),transparent)]" />
      <div className="hero-wall-ember absolute -inset-1/4 bg-[radial-gradient(35%_30%_at_50%_80%,color-mix(in_oklab,var(--ember)_34%,transparent),transparent_70%)] mix-blend-screen" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-[linear-gradient(0deg,var(--bg),transparent)]" />
    </div>
  );
}
