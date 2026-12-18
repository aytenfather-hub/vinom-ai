import { Lightbulb } from 'lucide-react';
import type { BlogBlock } from '@/lib/content/blog';
import type { Locale } from '@/lib/types';
import { CopyButton } from './copy-button';

/** Renders structured blog blocks with the brand type scale (works for EN + AR). */
export function BlogBody({ blocks, locale, labels }: { blocks: BlogBlock[]; locale: Locale; labels: { tip: string; prompt: string; copyPrompt: string; copied: string } }) {
  const L = (v: { en: string; ar: string }) => v[locale];
  return (
    <div className="flex flex-col gap-5 t-body-l text-text/90">
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'h2':
            return <h2 key={i} className="mt-6 text-[22px] font-bold leading-snug text-text md:text-[26px]">{L(b.text)}</h2>;
          case 'p':
            return <p key={i} className="text-pretty">{L(b.text)}</p>;
          case 'ul':
            return (
              <ul key={i} className="flex flex-col gap-2.5 ps-1">
                {b.items.map((it, k) => (
                  <li key={k} className="flex gap-3"><span aria-hidden className="mt-[0.7em] size-1.5 shrink-0 rounded-full bg-text-muted" /><span>{L(it)}</span></li>
                ))}
              </ul>
            );
          case 'ol':
            return (
              <ol key={i} className="flex flex-col gap-2.5">
                {b.items.map((it, k) => (
                  <li key={k} className="flex gap-3">
                    <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-sm bg-surface-2 font-mono text-[13px] text-text-muted">{k + 1}</span>
                    <span className="pt-0.5">{L(it)}</span>
                  </li>
                ))}
              </ol>
            );
          case 'quote':
            return <blockquote key={i} className="border-s-2 border-line ps-5 text-[20px] font-medium leading-relaxed text-text md:text-[22px]">{L(b.text)}</blockquote>;
          case 'tip':
            return (
              <aside key={i} className="flex gap-3 rounded-md border border-line bg-surface-1 p-4">
                <Lightbulb className="mt-1 size-5 shrink-0 text-warning" aria-hidden />
                <div><p className="mb-1 t-label text-text">{labels.tip}</p><p className="t-body text-text-muted">{L(b.text)}</p></div>
              </aside>
            );
          case 'prompt':
            return (
              <figure key={i} className="overflow-hidden rounded-md border border-line bg-surface-2">
                <figcaption className="flex items-center justify-between gap-2 border-b border-line ps-4 pe-1.5 py-1">
                  <span className="t-label text-text-muted">{b.label ? L(b.label) : labels.prompt}</span>
                  <CopyButton text={b.text} label={labels.copyPrompt} toastText={labels.copied} />
                </figcaption>
                <p dir="ltr" lang="en" className="px-4 py-3 text-start font-mono text-[14px] leading-relaxed text-text">{b.text}</p>
              </figure>
            );
        }
      })}
    </div>
  );
}
