import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Read-only 1–5 stars. The label (e.g. «4 من 5 نجوم») is for screen readers; the icons are hidden from them. */
export function Stars({ value, label, className }: { value: number; label: string; className?: string }) {
  return (
    <span role="img" aria-label={label} className={cn('inline-flex gap-0.5', className)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn('size-4', n <= value ? 'fill-ember text-ember' : 'text-line')} aria-hidden />
      ))}
    </span>
  );
}
