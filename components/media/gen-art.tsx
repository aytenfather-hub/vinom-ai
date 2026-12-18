import { useId } from 'react';
import { cn, hashStr } from '@/lib/utils';

/**
 * Deterministic generative cover art (SVG, ~1 KB, no network). Used for presets, models, tools, banners.
 * These are CONTENT colors (like a photo), not UI colors.
 */
const PALETTES = [
  ['#120c22', '#7a2e5c', '#ff7a50', '#ffd29a'],
  ['#051a22', '#0c5a6e', '#2fb3b3', '#dff7ef'],
  ['#0b130e', '#2b5a3a', '#9bbf62', '#f0e6aa'],
  ['#1e0f07', '#8f4a22', '#e3a15a', '#ffeccb'],
  ['#1b0712', '#8c1f48', '#f06f8a', '#ffd9de'],
  ['#0d0d10', '#3c3b42', '#9e9a94', '#f5f0e6'],
  ['#120c03', '#6b420c', '#dca12b', '#fff0bf'],
  ['#0b0a0f', '#5a140a', '#ff4a1c', '#ffc8a0'],
  ['#0a1220', '#3c5a7a', '#a6c4dc', '#f5fbff'],
  ['#04100c', '#145042', '#c8782a', '#fadc78'],
];

export function GenArt({ seed, className, rounded = true, label, children }: { seed: string; className?: string; rounded?: boolean; label?: string; children?: React.ReactNode }) {
  const h = hashStr(seed);
  const p = PALETTES[h % PALETTES.length];
  const r = (n: number) => ((h >>> n) % 1000) / 1000;
  // unique per instance: the same seed can render twice (e.g. hidden desktop panel + mobile sheet), and gradients
  // referenced from a display:none SVG don't paint
  const id = `g${h.toString(36)}${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const angle = Math.round(r(3) * 360);
  const blobs = [0, 1, 2].map((k) => ({ cx: 15 + r(k * 5 + 1) * 70, cy: 15 + r(k * 5 + 2) * 70, rr: 30 + r(k * 5 + 3) * 35, c: p[1 + k] }));
  const variant = h % 3;
  return (
    <div className={cn('relative overflow-hidden', rounded && 'rounded-md', className)} role={label ? 'img' : undefined} aria-label={label}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" aria-hidden>
        <defs>
          <linearGradient id={`${id}l`} gradientTransform={`rotate(${angle} .5 .5)`}>
            <stop offset="0" stopColor={p[0]} />
            <stop offset="1" stopColor={p[1]} />
          </linearGradient>
          {blobs.map((b, i) => (
            <radialGradient key={i} id={`${id}r${i}`}>
              <stop offset="0" stopColor={b.c} stopOpacity="0.95" />
              <stop offset="1" stopColor={b.c} stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>
        <rect width="100" height="100" fill={`url(#${id}l)`} />
        {blobs.map((b, i) => <circle key={i} cx={b.cx} cy={b.cy} r={b.rr} fill={`url(#${id}r${i})`} />)}
        {variant === 0 && <path d={`M0 ${70 + r(9) * 10} Q 25 ${55 + r(10) * 15} 50 ${68 + r(11) * 8} T 100 ${62 + r(12) * 12} V100 H0Z`} fill={p[0]} opacity=".85" />}
        {variant === 1 && <circle cx={30 + r(13) * 40} cy={35 + r(14) * 20} r={10 + r(15) * 8} fill={p[3]} opacity=".9" />}
        {variant === 2 && [0, 1, 2, 3].map((k) => <rect key={k} x={-20} y={20 + k * 18} width="140" height="6" fill={p[3]} opacity={0.08 + k * 0.05} transform={`rotate(${-12 + r(16) * 24} 50 50)`} />)}
      </svg>
      {children ? <div className="relative">{children}</div> : null}
    </div>
  );
}
