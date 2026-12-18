import { cn } from '@/lib/utils';

export const V_PATH = 'M22 28 H38 L50 62 L62 28 H78 L58 82 H42 Z';
export const SPARK_PATH = 'M80 11 C80.968 19.58 82.42 21.032 91 22 C82.42 22.968 80.968 24.42 80 33 C79.032 24.42 77.58 22.968 69 22 C77.58 21.032 79.032 19.58 80 11 Z';

/** The mark: ember tile (24% radius), ink V, spark. `variant="dark"` = ink tile, ember V, bone spark. */
export function Mark({ size = 32, className, variant = 'ember' }: { size?: number; className?: string; variant?: 'ember' | 'dark' }) {
  const tile = variant === 'ember' ? 'var(--ember)' : '#0B0A0F';
  const v = variant === 'ember' ? '#0B0A0F' : 'var(--ember)';
  const s = variant === 'ember' ? '#0B0A0F' : 'var(--bone)';
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={cn('shrink-0', className)} aria-hidden>
      <rect width="100" height="100" rx="24" fill={tile} />
      <path d={V_PATH} fill={v} />
      <path d={SPARK_PATH} fill={s} />
    </svg>
  );
}

/**
 * Full wordmark — uses the approved SVG files from brand/logos as-is.
 * English: mark + VINOM AI. Arabic: «ڤينوم» with the mark on the right.
 * Swaps for the light (Bone) theme via CSS.
 */
export function Wordmark({ locale, className, height = 26 }: { locale: string; className?: string; height?: number }) {
  const ar = locale === 'ar';
  const ratio = ar ? 403 / 124 : 595 / 110;
  const base = ar ? 'vinom-wordmark-ar' : 'vinom-wordmark';
  const w = Math.round(height * ratio);
  return (
    <span className={cn('relative inline-flex shrink-0', className)} style={{ width: w, height }}>
      <img src={`/brand/${base}-on-dark.svg`} alt="VINOM AI" width={w} height={height} className="h-full w-auto light:hidden" />
      <img src={`/brand/${base}-on-light.svg`} alt="VINOM AI" width={w} height={height} className="hidden h-full w-auto light:block" />
    </span>
  );
}
