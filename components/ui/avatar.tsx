import { cn, hashStr } from '@/lib/utils';

/** Generated avatar (no external images): two-tone gradient + initial. */
const tones = [
  ['var(--ember)', 'var(--ember-soft)'],
  ['var(--ultra)', 'var(--ultra-soft)'],
  ['var(--success)', 'var(--surface-3)'],
  ['var(--warning)', 'var(--surface-3)'],
  ['var(--text-muted)', 'var(--surface-3)'],
];
export function Avatar({ seed, name, size = 32, className, src }: { seed: string; name?: string; size?: number; className?: string; src?: string }) {
  const h = hashStr(seed);
  const [a, b] = tones[h % tones.length];
  const initial = (name || seed).trim().charAt(0).toUpperCase();
  return (
    <span className={cn('relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold text-ink select-none', className)} style={{ width: size, height: size, background: `linear-gradient(${(h % 360)}deg, ${a}, ${b})`, fontSize: size * 0.42 }} aria-hidden={!name} title={name}>
      {src ? <img src={src} alt="" className="absolute inset-0 size-full object-cover" /> : <span className="mix-blend-normal">{initial}</span>}
    </span>
  );
}
