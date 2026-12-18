'use client';
import * as React from 'react';
import { cn } from '@/lib/utils';

/** Sticky table of contents that highlights the section in view. */
export function LegalToc({ items, label }: { items: { id: string; title: string }[]; label: string }) {
  const [active, setActive] = React.useState(items[0]?.id);
  React.useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive(vis[0].target.id);
    }, { rootMargin: '-80px 0px -65% 0px' });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);
  return (
    <nav aria-label={label}>
      <p className="mb-3 t-label text-text">{label}</p>
      <ol className="flex flex-col border-s border-line">
        {items.map((it, i) => (
          <li key={it.id}>
            <a
              href={`#${it.id}`}
              aria-current={active === it.id ? 'location' : undefined}
              className={cn('-ms-px flex gap-2 border-s-2 py-1.5 ps-3 t-body transition-colors', active === it.id ? 'border-ember text-text' : 'border-transparent text-text-muted hover:text-text')}
            >
              <span className="font-mono text-[12px] leading-[inherit] opacity-60">{String(i + 1).padStart(2, '0')}</span>
              <span>{it.title}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
