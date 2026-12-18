import { DemoTag } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

/** Fictional brands, drawn as text wordmarks (no real logos). Each gets its own typographic treatment. */
const BRANDS: { name: string; className: string; dir?: 'rtl' }[] = [
  { name: 'NAKHLA', className: 'font-[family-name:var(--font-display)] tracking-[0.2em] text-[17px] font-extrabold' },
  { name: 'Sahra Studios', className: 'italic text-[19px] font-semibold tracking-tight' },
  { name: 'مدار', className: 'font-[family-name:var(--font-ar-display)] text-[24px] font-extrabold', dir: 'rtl' },
  { name: 'QAMAR/MEDIA', className: 'font-mono text-[15px] font-semibold tracking-wider' },
  { name: 'raml & co.', className: 'text-[20px] font-bold lowercase tracking-[-0.04em]' },
  { name: 'FALAK', className: 'font-[family-name:var(--font-display)] text-[18px] font-bold tracking-[0.35em]' },
];

export function FictionalWordmarks({ label, demoLabel, className }: { label: string; demoLabel: string; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center gap-5', className)}>
      <p className="flex items-center gap-2 t-caption text-text-muted">{label}<DemoTag label={demoLabel} /></p>
      <ul className="flex flex-wrap items-center justify-center gap-x-10 gap-y-5 text-text-muted" aria-label={label}>
        {BRANDS.map((b) => (
          <li key={b.name} dir={b.dir} translate="no" className={cn('select-none opacity-80 transition-opacity hover:opacity-100', b.className)}>{b.name}</li>
        ))}
      </ul>
    </div>
  );
}
